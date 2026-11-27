"use client";

/* ============================================================
   App atleta — porting del P35 Genesis Journal su React/Next.
   Fase 1, fetta 1: shell + tab, Oggi + Diario reali.
   Gli altri tab sono segnaposto "in arrivo".
   Letture dal DB esistente: nessuna modifica allo schema.
   ============================================================ */

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Wordmark } from "@/app/components/Wordmark";
import {
  DOW,
  DOWS,
  MONTHS,
  ymd,
  addDays,
  isMinor,
  minutesBetween,
} from "@/lib/dates";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = any;

const supabase = createClient();

/* ---------- helper puri (porting) ---------- */
function ageGAx(cat?: string | null): string | null {
  if (!cat) return null;
  const m = cat.match(/^(U\d+)[ET]$/);
  return m ? m[1] + " GA" : null;
}
function catsForDay(ds: string, G: Row, AOVER: Row[]): Set<string> {
  const set = new Set<string>();
  if (G.category) {
    set.add(G.category);
    const ga = ageGAx(G.category);
    if (ga) set.add(ga);
  }
  (G.extra_categories || []).forEach((c: string) => {
    if (c) {
      set.add(c);
      const ga = ageGAx(c);
      if (ga) set.add(ga);
    }
  });
  AOVER.filter((o) => o.date_from <= ds && o.date_to >= ds).forEach((o) => {
    const ga = ageGAx(o.category);
    if (o.mode === "remove") {
      set.delete(o.category);
      if (ga) set.delete(ga);
    } else if (o.mode === "add") {
      set.add(o.category);
      if (ga) set.add(ga);
    }
  });
  return set;
}
function weekendRuleViolated(dateStr: string, category?: string | null): boolean {
  if (!category) return false;
  const [a, b, c] = dateStr.split("-").map(Number);
  const wd = new Date(a, b - 1, c).getDay();
  if (wd !== 0 && wd !== 6) return false;
  const m = String(category).match(/U\s*(\d+)/i);
  if (!m) return false;
  const n = +m[1];
  if (wd === 6) return !(n === 16 || n === 18 || n === 21);
  if (wd === 0) return !(n === 12 || n === 14);
  return false;
}

interface Data {
  G: Row;
  EVENTS: Row[];
  SESS: Row[];
  SCHOOL: Row[];
  HOLIDAYS: Row[];
  CALHOL: Row[];
  EXCL: Set<string>;
  ALOGS: Row[];
  AOVER: Row[];
  ABS_LIST: Row[];
}

const TABS = [
  { v: "oggi", ic: "📅", label: "Oggi" },
  { v: "prog", ic: "🗓️", label: "Programma" },
  { v: "diario", ic: "📝", label: "Diario" },
  { v: "valuta", ic: "⭐", label: "Valutaz." },
  { v: "test", ic: "💪", label: "Test" },
  { v: "stats", ic: "📊", label: "Statistiche" },
  { v: "risorse", ic: "📚", label: "Risorse" },
  { v: "profilo", ic: "👤", label: "Profilo" },
];

export function AthleteApp({
  userId,
  userEmail,
}: {
  userId: string;
  userEmail: string;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [notLinked, setNotLinked] = useState(false);
  const [tab, setTab] = useState("oggi");

  const load = useCallback(async () => {
    const { data: g } = await supabase
      .from("goalies")
      .select(
        "id,full_name,last_name,category,extra_categories,year_of_birth,catches,consent_parent,person_id,online_coaching,club_id"
      )
      .eq("user_id", userId)
      .maybeSingle();
    if (!g) {
      setNotLinked(true);
      return;
    }
    const [ev, sf, sc, ho, ex, ch, dl, aov, ab] = await Promise.all([
      supabase.from("calendar_events").select("*").order("event_date").order("start_time"),
      supabase.from("session_feedback").select("*").eq("goalie_id", g.id),
      supabase.from("school_blocks").select("*").eq("goalie_id", g.id),
      supabase.from("school_holidays").select("*").eq("goalie_id", g.id),
      supabase.from("goalie_event_excl").select("event_id").eq("goalie_id", g.id),
      supabase.from("calendar_holidays").select("date_from,date_to"),
      supabase
        .from("daily_logs")
        .select("log_date")
        .eq("goalie_id", g.id)
        .order("log_date", { ascending: false })
        .limit(120),
      supabase
        .from("goalie_cat_overrides")
        .select("mode,category,date_from,date_to")
        .eq("goalie_id", g.id),
      supabase
        .from("absences")
        .select("*")
        .eq("goalie_id", g.id)
        .order("date_from", { ascending: false }),
    ]);
    setData({
      G: g,
      EVENTS: ev.data || [],
      SESS: sf.data || [],
      SCHOOL: sc.data || [],
      HOLIDAYS: ho.data || [],
      CALHOL: ch.data || [],
      EXCL: new Set((ex.data || []).map((x: Row) => x.event_id)),
      ALOGS: dl.data || [],
      AOVER: aov.data || [],
      ABS_LIST: ab.data || [],
    });
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  return (
    <div className="wrap athlete-body">
      <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "16px 0 14px" }}>
        <Wordmark section="JOURNAL" />
        <div style={{ flex: 1 }} />
        <span className="muted" style={{ fontSize: 12, fontFamily: "var(--font-mono)" }}>
          {data?.G?.full_name || data?.G?.last_name || ""}
        </span>
        <button className="btn ghost sm" onClick={signOut}>
          Esci
        </button>
      </div>

      {notLinked && (
        <div className="card">
          <h2>Account non collegato</h2>
          <p className="muted">
            Il tuo account ({userEmail}) non è ancora collegato a un portiere.
            Contatta l&apos;allenatore.
          </p>
        </div>
      )}

      {!notLinked && !data && <p className="muted">Caricamento…</p>}

      {data && (
        <>
          {tab === "oggi" && <OggiTab data={data} goDiario={() => setTab("diario")} />}
          {tab === "diario" && <DiarioTab data={data} reload={load} />}
          {!["oggi", "diario"].includes(tab) && (
            <div className="card">
              <h2>{TABS.find((t) => t.v === tab)?.label}</h2>
              <p className="muted">In arrivo — questo modulo verrà portato a breve.</p>
            </div>
          )}
        </>
      )}

      <nav className="tabbar">
        {TABS.map((t) => (
          <button
            key={t.v}
            className={tab === t.v ? "active" : ""}
            onClick={() => setTab(t.v)}
          >
            <span className="ic">{t.ic}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

/* ============================================================
   OGGI
   ============================================================ */
function OggiTab({ data, goDiario }: { data: Data; goDiario: () => void }) {
  const { G, EVENTS, SCHOOL, HOLIDAYS, CALHOL, EXCL, ALOGS, AOVER, ABS_LIST } = data;

  const onHol = (ds: string) =>
    HOLIDAYS.some((h) => h.date_from <= ds && h.date_to >= ds) ||
    CALHOL.some((h) => h.date_from <= ds && h.date_to >= ds);

  const absenceOn = (ds: string) =>
    ABS_LIST.find((a) => a.date_from <= ds && a.date_to >= ds);

  const myEvents = useCallback(
    (ds: string): Row[] => {
      const cats = catsForDay(ds, G, AOVER);
      return EVENTS.filter((e) => {
        if (e.event_date !== ds || EXCL.has(e.id)) return false;
        if (e.goalie_id === G.id) return true;
        if (G.club_id && e.club_id && e.club_id !== G.club_id) return false;
        if (e.event_type === "allenamento" && weekendRuleViolated(ds, e.category))
          return false;
        return !e.category || cats.has(e.category);
      }).sort((a, b) => (a.start_time || "").localeCompare(b.start_time || ""));
    },
    [EVENTS, EXCL, G, AOVER]
  );

  const schoolEvents = (d: Date): Row[] => {
    const ds = ymd(d);
    if (onHol(ds)) return [];
    return SCHOOL.filter((s) => s.weekday === d.getDay()).map((s) => ({
      event_type: "scuola",
      start_time: s.start_time,
      end_time: s.end_time,
      title: s.label || "Scuola",
      location: "",
    }));
  };

  const now = new Date();
  const ds = ymd(now);

  // streak
  const logSet = useMemo(() => new Set(ALOGS.map((l) => l.log_date)), [ALOGS]);
  let last7 = 0;
  for (let i = 0; i < 7; i++) if (logSet.has(ymd(addDays(now, -i)))) last7++;
  let streak = 0;
  {
    let d = new Date(now);
    if (!logSet.has(ds)) d = addDays(d, -1);
    while (logSet.has(ymd(d))) {
      streak++;
      d = addDays(d, -1);
    }
  }
  const filledToday = logSet.has(ds);
  const rad = 32,
    circ = 2 * Math.PI * rad,
    off = circ * (1 - last7 / 7);
  const bigNum = streak > 0 ? streak : last7;
  const ringLab = streak > 0 ? "🔥 di fila" : "su 7";

  const name = (G.full_name || G.last_name || "").split(/[ ,]/).pop();
  const minorLocked = isMinor(G.year_of_birth) && !G.consent_parent;

  const todayEvents = myEvents(ds)
    .concat(schoolEvents(now))
    .sort((a, b) => (a.start_time || "").localeCompare(b.start_time || ""));
  const todAbs = absenceOn(ds);

  const weekBlocks: { label: string; abs?: Row; evs: Row[] }[] = [];
  for (let i = 1; i <= 6; i++) {
    const d = addDays(now, i);
    const dd = ymd(d);
    const evs = myEvents(dd)
      .concat(schoolEvents(d))
      .sort((a, b) => (a.start_time || "").localeCompare(b.start_time || ""));
    if (evs.length)
      weekBlocks.push({
        label: `${DOW[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`,
        abs: absenceOn(dd),
        evs,
      });
  }

  return (
    <section>
      {!minorLocked && !filledToday && (
        <div className="card" style={{ background: "rgba(226,178,60,.12)", borderColor: "var(--warn)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <b>Non hai ancora compilato il diario di oggi.</b>
              <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                {streak > 0
                  ? `Sei a 🔥 ${streak} giorni di fila — non perdere la serie!`
                  : "Bastano 30 secondi."}
              </div>
            </div>
            <button className="btn" style={{ whiteSpace: "nowrap", width: "auto" }} onClick={goDiario}>
              Compila ora
            </button>
          </div>
        </div>
      )}
      {!minorLocked && filledToday && (
        <div className="card" style={{ background: "rgba(57,192,138,.1)", borderColor: "var(--ok)" }}>
          <b>Diario di oggi fatto ✓</b>{" "}
          {streak > 1 && <span className="muted">· 🔥 {streak} giorni di fila</span>}
        </div>
      )}

      <div className="card">
        <div className="ring-row">
          <div className="ring">
            <svg width="76" height="76" viewBox="0 0 76 76">
              <circle cx="38" cy="38" r={rad} fill="none" stroke="var(--line)" strokeWidth="7" />
              <circle
                cx="38"
                cy="38"
                r={rad}
                fill="none"
                stroke="var(--gold)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circ.toFixed(1)}
                strokeDashoffset={off.toFixed(1)}
              />
            </svg>
            <div className="ctr">
              <b>{bigNum}</b>
              <span>{ringLab}</span>
            </div>
          </div>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: "0 0 2px" }}>
              Ciao {name}
              {G.catches && (
                <span
                  style={{
                    fontSize: ".5em",
                    verticalAlign: "middle",
                    background: "rgba(203,178,122,.15)",
                    border: "1px solid var(--gold)",
                    color: "var(--gold)",
                    borderRadius: 4,
                    padding: "2px 7px",
                    fontWeight: 700,
                    letterSpacing: ".5px",
                    marginLeft: 6,
                  }}
                >
                  Catches {G.catches}
                </span>
              )}
            </h2>
            <div className="muted">
              {DOW[now.getDay()]} {now.getDate()} {MONTHS[now.getMonth()]}
            </div>
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          {todAbs && (
            <div className={"absrow " + reasonKind(todAbs.reason)}>
              <div style={{ flex: 1 }}>
                <b>Sei in assenza oggi</b> <span className="muted">({todAbs.reason})</span>
                {todAbs.note && (
                  <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                    {todAbs.note}
                  </div>
                )}
              </div>
            </div>
          )}
          {todayEvents.length === 0 && !todAbs && (
            <p className="muted">Niente in programma oggi.</p>
          )}
          {todayEvents.map((e, i) => (
            <EvRow key={i} e={e} absented={!!todAbs} />
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Prossimi giorni</h3>
        {weekBlocks.length === 0 && (
          <p className="muted">Nessun impegno nei prossimi giorni.</p>
        )}
        {weekBlocks.map((b, i) => (
          <div key={i}>
            <div style={{ margin: "8px 0 4px", fontWeight: 700 }}>
              <span className="muted" style={{ fontSize: 13 }}>
                {b.label}
                {b.abs && <span className="pill t-off" style={{ marginLeft: 6 }}>{b.abs.reason}</span>}
              </span>
            </div>
            {b.evs.map((e, j) => (
              <EvRow key={j} e={e} absented={!!b.abs} />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function reasonKind(r?: string): string {
  r = String(r || "").toLowerCase();
  if (r === "scuola") return "sch";
  if (r === "nazionale") return "naz";
  if (r === "infortunio" || r === "malattia") return "med";
  return "";
}

function EvRow({ e, absented }: { e: Row; absented: boolean }) {
  const tm =
    (e.start_time || "").slice(0, 5) +
    (e.end_time ? "–" + e.end_time.slice(0, 5) : "");
  return (
    <div className={`ev e-${e.event_type}${absented ? " absented" : ""}`}>
      <div className="tm">{tm || "—"}</div>
      <div style={{ flex: 1 }}>
        <div className="ti">{e.title || e.category || "Portieri"}</div>
        <div className="meta">
          <span className={"pill t-" + e.event_type}>{e.event_type}</span>{" "}
          {e.location || ""}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   DIARIO
   ============================================================ */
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

function DiarioTab({ data, reload }: { data: Data; reload: () => Promise<void> }) {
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

  // carica il log di oggi se già salvato
  useEffect(() => {
    if (minorLocked) return;
    let active = true;
    supabase
      .from("daily_logs")
      .select("*")
      .eq("goalie_id", G.id)
      .eq("log_date", ds)
      .maybeSingle()
      .then(({ data: l }) => {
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
    const { error } = await supabase
      .from("daily_logs")
      .upsert(log, { onConflict: "goalie_id,log_date" });
    if (error) setMsg("Errore: " + error.message);
    else {
      setMsg("Giornata salvata ✓");
      setExistedToday(true);
      await reload();
    }
  }

  // sessioni di oggi per Borg
  const cats = catsForDay(ds, G, AOVER);
  const todaySessions = EVENTS.filter((e) => {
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
        {todaySessions.map((e) => (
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
      res = await supabase
        .from("session_feedback")
        .update({ rpe, duration_min: dmin })
        .eq("id", existing.id);
    else
      res = await supabase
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
        <button className="btn sm save-sess" onClick={save}>
          {existing ? "Aggiorna" : "Salva"}
        </button>
      </div>
      <div className="ok" style={{ marginTop: 6 }}>
        {msg}
      </div>
    </div>
  );
}
