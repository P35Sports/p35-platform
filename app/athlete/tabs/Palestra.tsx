"use client";

/* ============================================================
   Palestra / off-ice — Journal atleta.
   Strada B: la piattaforma cattura l'ESECUZIONE + il carico,
   non la prescrizione (ogni atleta ha il suo preparatore).
   - Una seduta = 1 riga session_feedback (sRPE = rpe*durata,
     colonna generata) → entra nel motore carico/ACWR esistente.
   - Dettaglio esercizi = righe session_exercises; l'atleta
     TOCCA l'area (campo graficabile) e il nome è libero/opzionale.
   Nessun classificatore manuale, nessuna libreria centrale.
   ============================================================ */

import { useMemo, useState } from "react";
import { sb } from "../sb";
import { type Data, type Row } from "../shared";
import { RadarChart, LineChart } from "../charts";
import { ymd, parseYMD } from "@/lib/dates";

/* Tassonomia aree: codici canonici (mai tradotti nelle query),
   etichette IT qui (i18n lato UI). Validata con Paolo 2026-12-22. */
const AREAS: { code: string; label: string }[] = [
  { code: "LOWER_STR", label: "Forza gambe" },
  { code: "UPPER_STR", label: "Forza parte alta" },
  { code: "POWER", label: "Potenza" },
  { code: "CORE", label: "Core" },
  { code: "MOBILITY", label: "Mobilità" },
  { code: "REACTIVITY", label: "Reattività" },
  { code: "CONDITIONING", label: "Condizionamento" },
  { code: "PREHAB", label: "Prehab" },
];
const LABEL: Record<string, string> = Object.fromEntries(AREAS.map((a) => [a.code, a.label]));

interface Line {
  area: string;
  name: string;
  sets: string;
  reps: string;
  kg: string;
}
const emptyLine = (): Line => ({ area: "", name: "", sets: "", reps: "", kg: "" });

export function PalestraTab({ data, reload }: { data: Data; reload: () => Promise<void> }) {
  const G = data.G;
  const SX: Row[] = data.SX || [];
  const PRESETS: Row[] = data.PRESETS || [];

  const [date, setDate] = useState<string>(ymd(new Date()));
  const [rpe, setRpe] = useState<number>(6);
  const [dur, setDur] = useState<string>("60");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [msg, setMsg] = useState<string>("");
  const [busy, setBusy] = useState(false);

  // Autocomplete per-atleta: nomi già usati (nessuna libreria condivisa).
  const nameSuggestions = useMemo(() => {
    const s = new Set<string>();
    SX.forEach((x) => x.exercise_name && s.add(x.exercise_name));
    return Array.from(s).sort();
  }, [SX]);

  function setLine(i: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  }
  function addLine() {
    setLines((ls) => [...ls, emptyLine()]);
  }
  function removeLine(i: number) {
    setLines((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : ls));
  }

  // ---- Preset (template per-atleta): tocca per precompilare ----
  function applyPreset(p: Row) {
    const items: Row[] = Array.isArray(p.items) ? p.items : [];
    if (!items.length) return;
    setLines(
      items.map((it) => ({
        area: it.area || "",
        name: it.name || "",
        sets: it.sets != null ? String(it.sets) : "",
        reps: it.reps != null ? String(it.reps) : "",
        kg: "",
      }))
    );
    setMsg(`Preset "${p.name}" caricato — inserisci i carichi.`);
  }
  async function savePreset() {
    const filled = lines.filter((l) => l.area);
    if (!filled.length) {
      setMsg("Compila almeno un esercizio prima di salvarlo come preset.");
      return;
    }
    const name = typeof window !== "undefined" ? window.prompt("Nome del preset (es. Gym A, Power, Mobilità):") : "";
    if (!name || !name.trim()) return;
    const items = filled.map((l) => ({
      area: l.area,
      name: l.name.trim() || null,
      sets: l.sets ? Number(l.sets) : null,
      reps: l.reps ? Number(l.reps) : null,
    }));
    const { error } = await sb
      .from("exercise_presets")
      .insert({ owner_id: G.owner_id, goalie_id: G.id, name: name.trim(), items, sort_order: PRESETS.length });
    if (error) {
      setMsg("Errore preset: " + error.message);
      return;
    }
    setMsg(`Preset "${name.trim()}" salvato ✓`);
    await reload();
  }
  async function deletePreset(p: Row) {
    if (typeof window !== "undefined" && !window.confirm(`Eliminare il preset "${p.name}"?`)) return;
    const { error } = await sb.from("exercise_presets").delete().eq("id", p.id);
    if (error) {
      setMsg("Errore: " + error.message);
      return;
    }
    await reload();
  }

  async function save() {
    setMsg("");
    const filled = lines.filter((l) => l.area);
    if (!filled.length) {
      setMsg("Scegli l'area per almeno un esercizio.");
      return;
    }
    if (lines.some((l) => (l.name || l.sets || l.reps || l.kg) && !l.area)) {
      setMsg("Ogni esercizio compilato deve avere un'area.");
      return;
    }
    setBusy(true);
    const dmin = Number(dur) || null;
    // 1) la seduta (carico via sRPE generato)
    const { data: sf, error: e1 } = await sb
      .from("session_feedback")
      .insert({
        goalie_id: G.id,
        owner_id: G.owner_id, // così la vede anche il coach
        session_date: date,
        rpe,
        duration_min: dmin,
      })
      .select("id")
      .single();
    if (e1 || !sf) {
      setBusy(false);
      setMsg("Errore: " + (e1?.message || "salvataggio seduta"));
      return;
    }
    // 2) il dettaglio esercizi
    const payload = filled.map((l, i) => ({
      owner_id: G.owner_id,
      goalie_id: G.id,
      session_feedback_id: sf.id,
      session_date: date,
      area_code: l.area,
      exercise_name: l.name.trim() || null,
      sets: l.sets ? Number(l.sets) : null,
      reps: l.reps ? Number(l.reps) : null,
      load_kg: l.kg ? Number(l.kg) : null,
      sort_order: i,
    }));
    const { error: e2 } = await sb.from("session_exercises").insert(payload);
    setBusy(false);
    if (e2) {
      setMsg("Seduta salvata ma errore sugli esercizi: " + e2.message);
      return;
    }
    setMsg("Salvato ✓");
    setLines([emptyLine()]);
    setDur("60");
    setRpe(6);
    await reload();
  }

  /* ---- Grafico vista atleta: lavoro per area (ultimi 28 giorni) ---- */
  const since = ymd(new Date(Date.now() - 28 * 86400000));
  const recent = SX.filter((x) => x.session_date >= since);
  const byArea = AREAS.map((a) => recent.filter((x) => x.area_code === a.code).length);
  const maxArea = Math.max(1, ...byArea);

  /* ---- Progressione: esercizio nominato più frequente, miglior kg per data ---- */
  const prog = useMemo(() => {
    const counts: Record<string, number> = {};
    SX.forEach((x) => {
      if (x.exercise_name && x.load_kg != null) counts[x.exercise_name] = (counts[x.exercise_name] || 0) + 1;
    });
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    if (!top || top[1] < 2) return null;
    const name = top[0];
    const byDate: Record<string, number> = {};
    SX.filter((x) => x.exercise_name === name && x.load_kg != null).forEach((x) => {
      byDate[x.session_date] = Math.max(byDate[x.session_date] || 0, Number(x.load_kg));
    });
    const dates = Object.keys(byDate).sort();
    return {
      name,
      labels: dates.map((d) => {
        const dt = parseYMD(d);
        return `${dt.getDate()}/${dt.getMonth() + 1}`;
      }),
      values: dates.map((d) => byDate[d]),
    };
  }, [SX]);

  const gymSessions = useMemo(() => {
    const m: Record<string, { n: number; areas: Set<string> }> = {};
    SX.forEach((x) => {
      const k = x.session_feedback_id || x.session_date;
      if (!m[k]) m[k] = { n: 0, areas: new Set() };
      m[k].n++;
      m[k].areas.add(x.area_code);
    });
    return SX.slice()
      .sort((a, b) => (a.session_date < b.session_date ? 1 : -1))
      .reduce((acc: Row[], x) => {
        if (!acc.find((y) => (y.session_feedback_id || y.session_date) === (x.session_feedback_id || x.session_date)))
          acc.push(x);
        return acc;
      }, [])
      .slice(0, 8)
      .map((x) => ({
        date: x.session_date,
        info: m[x.session_feedback_id || x.session_date],
      }));
  }, [SX]);

  return (
    <div>
      {/* ---------- LOGGER ---------- */}
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Nuova seduta palestra</h2>

        <div className="rpe" style={{ marginBottom: 10 }}>
          <span className="muted" style={{ fontSize: 13 }}>
            Data
          </span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>

        {PRESETS.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
            {PRESETS.map((p) => (
              <span
                key={p.id}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  background: "var(--panel2)",
                  border: "1px solid var(--line)",
                  borderRadius: 14,
                  padding: "4px 6px 4px 11px",
                  fontSize: 12,
                }}
              >
                <button
                  type="button"
                  onClick={() => applyPreset(p)}
                  style={{ background: "none", border: "none", color: "var(--ink)", cursor: "pointer", font: "inherit", padding: 0 }}
                >
                  {p.name}
                </button>
                <button
                  type="button"
                  onClick={() => deletePreset(p)}
                  aria-label="Elimina preset"
                  style={{ background: "none", border: "none", color: "var(--mut)", cursor: "pointer", padding: "0 2px" }}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        )}

        {lines.map((l, i) => (
          <div
            key={i}
            style={{
              background: "var(--panel2)",
              borderRadius: 10,
              padding: 10,
              margin: "0 0 10px",
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
              {AREAS.map((a) => (
                <button
                  key={a.code}
                  type="button"
                  className={"btn sm" + (l.area === a.code ? "" : " ghost")}
                  onClick={() => setLine(i, { area: a.code })}
                  style={{ fontSize: 12 }}
                >
                  {a.label}
                </button>
              ))}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              <input
                list="sx-names"
                placeholder="Esercizio (opzionale)"
                value={l.name}
                onChange={(e) => setLine(i, { name: e.target.value })}
                style={{ flex: "2 1 160px" }}
              />
              <input
                type="number"
                inputMode="numeric"
                placeholder="serie"
                value={l.sets}
                onChange={(e) => setLine(i, { sets: e.target.value })}
                style={{ flex: "1 1 60px", minWidth: 60 }}
              />
              <input
                type="number"
                inputMode="numeric"
                placeholder="rip"
                value={l.reps}
                onChange={(e) => setLine(i, { reps: e.target.value })}
                style={{ flex: "1 1 60px", minWidth: 60 }}
              />
              <input
                type="number"
                inputMode="decimal"
                placeholder="kg"
                value={l.kg}
                onChange={(e) => setLine(i, { kg: e.target.value })}
                style={{ flex: "1 1 60px", minWidth: 60 }}
              />
              <button type="button" className="btn ghost sm" onClick={() => removeLine(i)} aria-label="Rimuovi">
                ✕
              </button>
            </div>
          </div>
        ))}
        <datalist id="sx-names">
          {nameSuggestions.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          <button type="button" className="btn ghost sm" onClick={addLine}>
            + Aggiungi esercizio
          </button>
          <button type="button" className="btn ghost sm" onClick={savePreset}>
            ★ Salva come preset
          </button>
        </div>

        <label className="fld" style={{ margin: "8px 0 6px" }}>
          <div className="lab">
            <span>Intensità seduta (Borg 0–10)</span>
            <span className="v">{rpe}</span>
          </div>
          <input type="range" min="0" max="10" step="1" value={rpe} onChange={(e) => setRpe(Number(e.target.value))} />
        </label>
        <div className="rpe">
          <span className="muted" style={{ fontSize: 13 }}>
            Minuti
          </span>
          <input type="number" inputMode="numeric" value={dur} onChange={(e) => setDur(e.target.value)} />
          <button className="btn sm" onClick={save} disabled={busy}>
            {busy ? "Salvo…" : "Salva seduta"}
          </button>
        </div>
        {msg && (
          <div className={msg.startsWith("Errore") || msg.startsWith("Ogni") || msg.startsWith("Scegli") ? "err" : "ok"} style={{ marginTop: 8 }}>
            {msg}
          </div>
        )}
      </div>

      {/* ---------- GRAFICO: lavoro per area ---------- */}
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Lavoro per area · ultimi 28 giorni</h2>
        {recent.length === 0 ? (
          <p className="muted">Nessun esercizio registrato negli ultimi 28 giorni.</p>
        ) : (
          <RadarChart
            labels={AREAS.map((a) => a.label)}
            rMax={maxArea}
            datasets={[
              {
                label: "N. esercizi",
                data: byArea,
                borderColor: "#37e5d4",
                backgroundColor: "rgba(55,229,212,.22)",
                pointBackgroundColor: "#37e5d4",
              },
            ]}
          />
        )}
      </div>

      {/* ---------- PROGRESSIONE staple lift ---------- */}
      {prog && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Progressione · {prog.name}</h2>
          <LineChart
            labels={prog.labels}
            datasets={[
              {
                label: "Carico max (kg)",
                data: prog.values,
                borderColor: "#37e5d4",
                backgroundColor: "rgba(55,229,212,.15)",
                tension: 0.25,
                fill: true,
              },
            ]}
            height={180}
          />
        </div>
      )}

      {/* ---------- ULTIME SEDUTE ---------- */}
      {gymSessions.length > 0 && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Ultime sedute</h2>
          {gymSessions.map((s, i) => {
            const dt = parseYMD(s.date);
            return (
              <div
                key={i}
                style={{ display: "flex", gap: 8, padding: "6px 0", borderBottom: "1px solid var(--line)" }}
              >
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 13, minWidth: 64 }}>
                  {dt.getDate()}/{dt.getMonth() + 1}
                </span>
                <span className="muted" style={{ fontSize: 13 }}>
                  {s.info.n} eserc. · {Array.from(s.info.areas).map((c) => LABEL[c as string] || c).join(", ")}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
