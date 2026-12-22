"use client";

/* ============================================================
   Palestra / off-ice (coach) — lavoro per area dei portieri.
   Legge session_exercises (dettaglio esercizi dell'atleta) +
   session_feedback (sRPE). Nessun DB change.
   Metrica: carico sRPE della seduta ripartito sulle aree toccate
   (peso = n. esercizi per area / totale esercizi della seduta).
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { MONTHS, MONTHS_FULL, ymd, addDays, startOfWeek } from "@/lib/dates";
import { sb } from "./sb";
import "@/app/athlete/charts";
import { Chart as ChartJS, BarController, BarElement } from "chart.js";
import { Chart as RCChart } from "react-chartjs-2";

ChartJS.register(BarController, BarElement);

type Row = any;
const SRPE = (s: Row): number => (s.srpe != null ? s.srpe : (s.rpe || 0) * (s.duration_min || 0));

const AREAS: [string, string][] = [
  ["LOWER_STR", "Forza gambe"],
  ["UPPER_STR", "Forza parte alta"],
  ["POWER", "Potenza"],
  ["CORE", "Core"],
  ["MOBILITY", "Mobilità"],
  ["REACTIVITY", "Reattività"],
  ["CONDITIONING", "Condizionamento"],
  ["PREHAB", "Prehab"],
];

export function CoachPalestra({ allowedCats = null }: { allowedCats?: string[] | null }) {
  const inScope = (g: Row) =>
    !allowedCats || allowedCats.includes(g.category) || (g.extra_categories || []).some((c: string) => allowedCats!.includes(c));

  const [goalies, setGoalies] = useState<Row[]>([]);
  const [sess, setSess] = useState<Row[]>([]);
  const [sx, setSx] = useState<Row[]>([]);
  const [gid, setGid] = useState("");
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [fCat, setFCat] = useState("");
  const [period, setPeriod] = useState<"week" | "month">("month");
  const [anchor, setAnchor] = useState<Date>(new Date());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [g, sf, ex] = await Promise.all([
        sb.from("goalies").select("id,full_name,last_name,category,extra_categories,plan_roster,is_own").is("merged_into", null).order("full_name"),
        sb.from("session_feedback").select("id,goalie_id,session_date,srpe,rpe,duration_min"),
        sb.from("session_exercises").select("goalie_id,session_feedback_id,session_date,area_code,exercise_name,load_kg"),
      ]);
      setGoalies((g.data || []).filter(inScope));
      setSess(sf.data || []);
      setSx(ex.data || []);
      setLoading(false);
    })();
  }, []);

  const range = useMemo(() => {
    if (period === "week") {
      const s = startOfWeek(anchor);
      return { start: s, end: addDays(s, 6), label: `${s.getDate()} ${MONTHS[s.getMonth()]} – ${addDays(s, 6).getDate()} ${MONTHS[addDays(s, 6).getMonth()]}` };
    }
    const s = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const e = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    return { start: s, end: e, label: `${MONTHS_FULL[s.getMonth()]} ${s.getFullYear()}` };
  }, [period, anchor]);

  function shift(dir: number) {
    const a = new Date(anchor);
    if (period === "week") a.setDate(a.getDate() + 7 * dir);
    else a.setMonth(a.getMonth() + dir);
    setAnchor(a);
  }

  const srpeById = useMemo(() => {
    const m: Record<string, number> = {};
    sess.forEach((s) => { m[s.id] = SRPE(s); });
    return m;
  }, [sess]);

  // Carico sRPE per area nel periodo (ripartito per n. esercizi/area)
  const { areaLoad, areaCount, nSess, nEx, totLoad } = useMemo(() => {
    const d1 = ymd(range.start), d2 = ymd(range.end);
    const ex = sx.filter((x) => x.goalie_id === gid && x.session_date >= d1 && x.session_date <= d2);
    const bySession: Record<string, { areas: Record<string, number> }> = {};
    ex.forEach((x) => {
      const k = x.session_feedback_id || "d:" + x.session_date;
      (bySession[k] ||= { areas: {} }).areas[x.area_code] = ((bySession[k].areas[x.area_code] || 0) + 1);
    });
    const load: Record<string, number> = {};
    const cnt: Record<string, number> = {};
    AREAS.forEach(([c]) => { load[c] = 0; cnt[c] = 0; });
    Object.entries(bySession).forEach(([k, v]) => {
      const total = Object.values(v.areas).reduce((a, b) => a + b, 0);
      const srpe = k.startsWith("d:") ? 0 : (srpeById[k] ?? 0);
      Object.entries(v.areas).forEach(([area, c]) => {
        if (load[area] == null) return; // area fuori tassonomia: ignora
        load[area] += total ? srpe * (c / total) : 0;
        cnt[area] += c;
      });
    });
    const totLoad = Object.values(load).reduce((a, b) => a + b, 0);
    return { areaLoad: load, areaCount: cnt, nSess: Object.keys(bySession).length, nEx: ex.length, totLoad };
  }, [sx, gid, range, srpeById]);

  // ACWR 7:28 sul carico TOTALE (tutte le sedute con feedback) del portiere
  const acwr = useMemo(() => {
    if (!gid) return null;
    const now = new Date();
    const loadN = (n: number) =>
      Array.from({ length: n }, (_, i) => {
        const ds = ymd(addDays(now, -i));
        return sess.filter((s) => s.goalie_id === gid && s.session_date === ds).reduce((a, s) => a + SRPE(s), 0);
      }).reduce((a, b) => a + b, 0);
    const chronic = loadN(28) / 28;
    return chronic > 0 ? loadN(7) / 7 / chronic : null;
  }, [sess, gid]);

  let acwrColor = "var(--mut)", acwrLabel = "dati insuff.";
  if (acwr != null) {
    if (acwr > 1.6) { acwrColor = "#ef5a4d"; acwrLabel = "sovraccarico"; }
    else if (acwr > 1.35) { acwrColor = "var(--warn)"; acwrLabel = "caricamento"; }
    else if (acwr < 0.85) { acwrColor = "var(--ice)"; acwrLabel = "scarico"; }
    else { acwrColor = "var(--ok)"; acwrLabel = "ottimale"; }
  }

  const selected = goalies.find((g) => g.id === gid);
  const barData = AREAS.map(([c]) => Math.round(areaLoad[c] || 0));
  const maxLoad = Math.max(1, ...barData);

  return (
    <section>
      <div className="card">
        <div className="toolbar">
          <div className="seg">
            <button className={scope === "mine" ? "active" : ""} onClick={() => setScope("mine")}>👤 Miei</button>
            <button className={scope === "all" ? "active" : ""} onClick={() => setScope("all")}>📂 Tutti</button>
          </div>
          <label className="fld">
            Categoria
            <select value={fCat} onChange={(e) => setFCat(e.target.value)}>
              <option value="">— tutte —</option>
              {[...new Set(goalies.flatMap((g: Row) => [g.category, ...(g.extra_categories || [])]).filter(Boolean))].sort().map((c) => <option key={c as string} value={c as string}>{c as string}</option>)}
            </select>
          </label>
          <label className="fld">
            Portiere
            <select value={gid} onChange={(e) => setGid(e.target.value)}>
              <option value="">— scegli —</option>
              {goalies
                .filter((g) => (scope === "mine" ? g.plan_roster || g.is_own : true))
                .filter((g) => !fCat || g.category === fCat || (g.extra_categories || []).includes(fCat))
                .map((g) => (
                  <option key={g.id} value={g.id}>{g.full_name || g.last_name}{g.category ? " · " + g.category : ""}</option>
                ))}
            </select>
          </label>
          <label className="fld">
            Vista
            <select value={period} onChange={(e) => setPeriod(e.target.value as "week" | "month")}>
              <option value="week">Settimana</option>
              <option value="month">Mese</option>
            </select>
          </label>
          <div className="weeknav">
            <button className="btn ghost sm" onClick={() => shift(-1)}>←</button>
            <button className="btn ghost sm" onClick={() => setAnchor(new Date())}>Oggi</button>
            <button className="btn ghost sm" onClick={() => shift(1)}>→</button>
            <span className="wk">{range.label}</span>
          </div>
        </div>
        <p className="muted" style={{ fontSize: 12, margin: "8px 0 0" }}>
          <b>Carico per area</b> = sRPE della seduta (Borg × minuti) ripartito sulle aree lavorate. L&apos;ACWR è sul
          carico totale del portiere. I dati arrivano dal diario Palestra dell&apos;atleta.
        </p>
      </div>

      {loading && <p className="muted">Caricamento…</p>}
      {!loading && !gid && <div className="card muted">Scegli un portiere per vedere il lavoro off-ice per area.</div>}

      {!loading && gid && (
        <>
          <div className="card">
            <h3 style={{ margin: "0 0 10px" }}>{selected?.full_name || selected?.last_name}</h3>
            <div className="kpis">
              <div className="kpi"><div className="k">Carico off-ice</div><div className="v">{Math.round(totLoad)}</div><div className="s">sRPE · {period === "week" ? "settimana" : "mese"}</div></div>
              <div className="kpi"><div className="k">Sedute</div><div className="v">{nSess}</div><div className="s">nel periodo</div></div>
              <div className="kpi"><div className="k">Esercizi</div><div className="v">{nEx}</div><div className="s">nel periodo</div></div>
              <div className="kpi"><div className="k">ACWR 7:28</div><div className="v" style={{ color: acwrColor }}>{acwr == null ? "—" : acwr.toFixed(2)}</div><div className="s" style={{ color: acwrColor }}>{acwrLabel}</div></div>
            </div>

            {nSess === 0 ? (
              <p className="muted" style={{ marginTop: 12 }}>Nessuna seduta palestra registrata nel periodo.</p>
            ) : (
              <div style={{ marginTop: 12, height: 300 }}>
                <RCChart
                  type="bar"
                  data={{
                    labels: AREAS.map(([, l]) => l),
                    datasets: [{ type: "bar" as const, label: "Carico sRPE", data: barData, backgroundColor: "#37e5d4", borderRadius: 3 }],
                  }}
                  options={{
                    indexAxis: "y" as const,
                    responsive: true, maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                      x: { beginAtZero: true, suggestedMax: maxLoad, ticks: { color: "#93a6c0" }, grid: { color: "#1c2b42" }, title: { display: true, text: "Carico sRPE", color: "#93a6c0" } },
                      y: { ticks: { color: "#93a6c0", font: { size: 11 } }, grid: { display: false } },
                    },
                  }}
                />
              </div>
            )}
          </div>

          {nSess > 0 && (
            <div className="card">
              <h3 style={{ margin: "0 0 10px" }}>Dettaglio per area</h3>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ textAlign: "left", color: "var(--mut)", fontSize: 11, textTransform: "uppercase" }}>
                      <th style={{ padding: "4px" }}>Area</th>
                      <th style={{ padding: "4px", textAlign: "right" }}>Carico sRPE</th>
                      <th style={{ padding: "4px", textAlign: "right" }}>Quota</th>
                      <th style={{ padding: "4px", textAlign: "right" }}>Esercizi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {AREAS.map(([c, l]) => (
                      <tr key={c} style={{ borderTop: "1px solid var(--line-soft)" }}>
                        <td style={{ padding: "5px 4px" }}>{l}</td>
                        <td style={{ padding: "5px 4px", textAlign: "right" }}>{Math.round(areaLoad[c] || 0)}</td>
                        <td style={{ padding: "5px 4px", textAlign: "right", color: "var(--mut)" }}>{totLoad ? Math.round((areaLoad[c] / totLoad) * 100) + "%" : "—"}</td>
                        <td style={{ padding: "5px 4px", textAlign: "right", color: "var(--mut)" }}>{areaCount[c] || 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
