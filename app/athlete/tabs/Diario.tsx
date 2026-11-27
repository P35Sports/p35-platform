"use client";

import { useEffect, useState } from "react";
import { DOW, MONTHS, ymd, isMinor, minutesBetween } from "@/lib/dates";
import {
  type Data,
  type Row,
  catsForDay,
  weekendRuleViolated,
} from "../shared";
import { sb } from "../sb";
import { LoadFeedback } from "./LoadFeedback";

const SCALES_MAIN = [
  { k: "sleepq", emo: ["😫", "😕", "😐", "🙂", "😄"], lo: "Malissimo", hi: "Benissimo", lab: "Come hai dormito?" },
  { k: "fat", emo: ["😃", "🙂", "😐", "😓", "🥵"], lo: "Nessuna", hi: "Distrutto", lab: "Quanta fatica senti?" },
  { k: "str", emo: ["😌", "🙂", "😐", "😟", "😣"], lo: "Calmo", hi: "Molto stress", lab: "Livello di stress" },
  { k: "sore", emo: ["💪", "🙂", "😐", "😣", "🥴"], lo: "Nessuno", hi: "Molti", lab: "Dolori muscolari" },
];
const SCALES_EXTRA = [
  { k: "emorn", emo: ["🪫", "😴", "😐", "🙂", "⚡"], lo: "A terra", hi: "Carico", lab: "Energia appena sveglio" },
  { k: "mood", emo: ["😞", "😕", "😐", "🙂", "😄"], lo: "Giù", hi: "Alla grande", lab: "Umore" },
  { k: "eve", emo: ["🪫", "😴", "😐", "🙂", "⚡"], lo: "Esausto", hi: "Ancora carico", lab: "Energia a fine giornata" },
];

export function DiarioTab({ data, reload }: { data: Data; reload: () => Promise<void> }) {
  const { G, EVENTS, SESS, AOVER, EXCL } = data;
  const now = new Date();
  const ds = ymd(now);
  const minorLocked = isMinor(G.year_of_birth) && !G.consent_parent;

  const [scale, setScale] = useState<Record<string, number>>({});
  const [bed, setBed] = useState("");
  const [wake, setWake] = useState("");
  const [weight, setWeight] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [existedToday, setExistedToday] = useState(false);

  useEffect(() => {
    if (minorLocked) return;
    let active = true;
    sb.from("daily_logs")
      .select("*")
      .eq("goalie_id", G.id)
      .eq("log_date", ds)
      .maybeSingle()
      .then(({ data: l }: { data: Row }) => {
        if (!active || !l) return;
        const s: Record<string, number> = {};
        if (l.sleep_quality) s.sleepq = l.sleep_quality;
        if (l.fatigue) s.fat = l.fatigue;
        if (l.stress) s.str = l.stress;
        if (l.soreness) s.sore = l.soreness;
        if (l.energy_morning) s.emorn = l.energy_morning;
        if (l.mood) s.mood = l.mood;
        if (l.energy_evening) s.eve = l.energy_evening;
        setScale(s);
        setBed(l.bedtime ? l.bedtime.slice(0, 5) : "");
        setWake(l.wake_time ? l.wake_time.slice(0, 5) : "");
        setWeight(l.weight_kg ?? "");
        setNote(l.notes ?? "");
        setExistedToday(true);
        setMsg("Hai già salvato oggi — puoi aggiornare.");
      });
    return () => {
      active = false;
    };
  }, [G.id, ds, minorLocked]);

  const sleepHrs = (): number | null => {
    if (!bed || !wake) return null;
    const tm = (s: string) => {
      const [h, m] = s.split(":").map(Number);
      return h * 60 + m;
    };
    let d = tm(wake) - tm(bed);
    if (d < 0) d += 1440;
    return Math.round(d / 6) / 10;
  };

  const readiness = (): number | null => {
    const { sleepq, fat, str, sore } = scale;
    if (sleepq && fat && str && sore) {
      return Math.max(
        1,
        Math.min(5, Math.round((sleepq + (6 - fat) + (6 - str) + (6 - sore)) / 4))
      );
    }
    return null;
  };

  async function saveDay() {
    const sh = sleepHrs();
    const ready = readiness();
    const sv = (k: string) => (scale[k] != null ? scale[k] : null);
    const log = {
      goalie_id: G.id,
      log_date: ds,
      bedtime: bed || null,
      wake_time: wake || null,
      sleep_hours: sh,
      sleep_quality: sv("sleepq"),
      energy_morning: sv("emorn"),
      readiness: ready,
      fatigue: sv("fat"),
      stress: sv("str"),
      soreness: sv("sore"),
      mood: sv("mood"),
      energy_evening: sv("eve"),
      weight_kg: weight ? Number(weight) : null,
      notes: note.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await sb
      .from("daily_logs")
      .upsert(log, { onConflict: "goalie_id,log_date" });
    if (error) setMsg("Errore: " + error.message);
    else {
      setMsg("Giornata salvata ✓");
      setExistedToday(true);
      await reload();
    }
  }

  const cats = catsForDay(ds, G, AOVER);
  const todaySessions = EVENTS.filter((e: Row) => {
    if (e.event_date !== ds || EXCL.has(e.id)) return false;
    if (!["allenamento", "palestra", "partita"].includes(e.event_type)) return false;
    if (e.goalie_id === G.id) return true;
    if (G.club_id && e.club_id && e.club_id !== G.club_id) return false;
    if (e.event_type === "allenamento" && weekendRuleViolated(ds, e.category)) return false;
    return !e.category || cats.has(e.category);
  });

  if (minorLocked) {
    return (
      <section>
        <div className="card">
          <h2>Diario in attesa di consenso</h2>
          <p className="muted">
            Per i minorenni il diario si attiva quando l&apos;allenatore registra
            il consenso dei genitori. Parlane con lui.
          </p>
        </div>
      </section>
    );
  }

  const ready = readiness();

  return (
    <section>
      <LoadFeedback data={data} />
      <div className="card">
        <h2>Come stai oggi?</h2>
        <div className="muted" style={{ marginBottom: 16, fontSize: 13 }}>
          {DOW[now.getDay()]} {now.getDate()} {MONTHS[now.getMonth()]}
        </div>

        <div className="scale">
          <div className="lab">A che ora sei andato a letto → sveglio?</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="time" value={bed} onChange={(e) => setBed(e.target.value)} style={{ flex: 1 }} />
            <span className="muted">→</span>
            <input type="time" value={wake} onChange={(e) => setWake(e.target.value)} style={{ flex: 1 }} />
          </div>
          <div style={{ marginTop: 9 }}>
            <span className="chip">
              Dormito: <b>{sleepHrs() != null ? sleepHrs() + "h" : "—"}</b>
            </span>
          </div>
        </div>

        {SCALES_MAIN.map((s) => (
          <ScaleRow key={s.k} s={s} value={scale[s.k]} onPick={(v) => setScale((p) => ({ ...p, [s.k]: v }))} />
        ))}

        <div
          style={{
            margin: "4px 0 16px",
            padding: "12px 14px",
            borderRadius: "var(--radius-sm)",
            background: "rgba(63,207,150,.1)",
            border: "1px solid rgba(63,207,150,.35)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span style={{ fontWeight: 700 }}>Readiness di oggi</span>
          <span style={{ fontSize: 22, fontWeight: 800 }}>{ready ? ready + "/5" : "—"}</span>
        </div>

        <details className="extra">
          <summary>Aggiungi dettagli (opzionale)</summary>
          <div style={{ padding: "6px 0 2px" }}>
            {SCALES_EXTRA.map((s) => (
              <ScaleRow key={s.k} s={s} value={scale[s.k]} onPick={(v) => setScale((p) => ({ ...p, [s.k]: v }))} />
            ))}
            <label className="fld">
              <div className="lab">Peso (kg)</div>
              <input type="number" step="0.1" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
            </label>
            <label className="fld">
              <div className="lab">Note</div>
              <input placeholder="come ti senti, dolori, ecc." value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
          </div>
        </details>

        <button className="btn" onClick={saveDay}>
          {existedToday ? "Aggiorna giornata" : "Salva giornata"}
        </button>
        <div className="ok" style={{ marginTop: 8 }}>
          {msg}
        </div>
      </div>

      <div className="card">
        <h2>Allenamenti di oggi — Borg</h2>
        <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
          Dopo ogni sessione, quanto è stata intensa? (0 = riposo, 10 = massimale)
        </p>
        {todaySessions.length === 0 && (
          <p className="muted">Nessun allenamento in programma oggi.</p>
        )}
        {todaySessions.map((e: Row) => (
          <BorgRow key={e.id} e={e} G={G} SESS={SESS} ds={ds} reload={reload} />
        ))}
      </div>
    </section>
  );
}

function ScaleRow({
  s,
  value,
  onPick,
}: {
  s: { k: string; emo: string[]; lo: string; hi: string; lab: string };
  value?: number;
  onPick: (v: number) => void;
}) {
  return (
    <div className="scale">
      <div className="lab">{s.lab}</div>
      <div className="opts">
        {s.emo.map((e, i) => (
          <button
            key={i}
            type="button"
            className={value === i + 1 ? "on" : ""}
            aria-label={`${i + 1}/5`}
            onClick={() => onPick(i + 1)}
          >
            {e}
          </button>
        ))}
      </div>
      <div className="ends">
        <span>{s.lo}</span>
        <span>{s.hi}</span>
      </div>
    </div>
  );
}

function BorgRow({
  e,
  G,
  SESS,
  ds,
  reload,
}: {
  e: Row;
  G: Row;
  SESS: Row[];
  ds: string;
  reload: () => Promise<void>;
}) {
  const existing = SESS.find((s) => s.event_id === e.id && s.session_date === ds);
  const defDur = minutesBetween(e.start_time, e.end_time) || 60;
  const [rpe, setRpe] = useState<number>(existing ? existing.rpe : 5);
  const [dur, setDur] = useState<string>(String(existing ? existing.duration_min : defDur));
  const [msg, setMsg] = useState("");
  const tm = (e.start_time || "").slice(0, 5);

  async function save() {
    const dmin = Number(dur) || null;
    let res;
    if (existing)
      res = await sb
        .from("session_feedback")
        .update({ rpe, duration_min: dmin })
        .eq("id", existing.id);
    else
      res = await sb
        .from("session_feedback")
        .insert({ goalie_id: G.id, event_id: e.id, session_date: ds, rpe, duration_min: dmin });
    if (res.error) setMsg("Errore: " + res.error.message);
    else {
      setMsg("Salvato ✓");
      await reload();
    }
  }

  return (
    <div className="card" style={{ margin: "0 0 10px", background: "var(--panel2)" }}>
      <div style={{ fontWeight: 700 }}>
        {tm} · {e.title || e.category || "Portieri"}{" "}
        <span className={"pill t-" + e.event_type}>{e.event_type}</span>
      </div>
      <label className="fld" style={{ margin: "8px 0 6px" }}>
        <div className="lab">
          <span>Intensità (Borg 0–10)</span>
          <span className="v">{rpe}</span>
        </div>
        <input
          type="range"
          min="0"
          max="10"
          step="1"
          value={rpe}
          onChange={(ev) => setRpe(Number(ev.target.value))}
        />
      </label>
      <div className="rpe">
        <span className="muted" style={{ fontSize: 13 }}>
          Minuti
        </span>
        <input type="number" inputMode="numeric" value={dur} onChange={(ev) => setDur(ev.target.value)} />
        <button className="btn sm" onClick={save}>
          {existing ? "Aggiorna" : "Salva"}
        </button>
      </div>
      <div className="ok" style={{ marginTop: 6 }}>
        {msg}
      </div>
    </div>
  );
}
