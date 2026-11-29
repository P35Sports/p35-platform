"use client";

/* ============================================================
   Presenze (coach) — fetta 1: marcatura presente/assente per evento.
   Per ogni allenamento/partita della settimana mostra i portieri della
   categoria; il coach segna chi era assente (goalie_event_excl).
   Presente = nessuna riga excl (default). Mostra anche le assenze del giorno.
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { DOW, MONTHS, ymd, addDays, startOfWeek } from "@/lib/dates";
import { sb } from "./sb";
import { PresenzeMatrix } from "./PresenzeMatrix";

type Row = any;
const TRAIN = ["allenamento", "palestra", "partita"];

export function Presenze({ userId, allowedCats = null }: { userId: string; allowedCats?: string[] | null }) {
  const inScope = (g: Row) => !allowedCats || allowedCats.includes(g.category) || (g.extra_categories || []).some((c: string) => allowedCats!.includes(c));
  const catOk = (c?: string | null) => !allowedCats || (!!c && allowedCats.includes(c));
  const [weekStart, setWeekStart] = useState<Date>(startOfWeek(new Date()));
  const [events, setEvents] = useState<Row[]>([]);
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [excl, setExcl] = useState<Set<string>>(new Set());
  const [cdr, setCdr] = useState<Row[]>([]);
  const [absences, setAbsences] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"marca" | "matrice">("marca");
  const [fCat, setFCat] = useState("");

  const weekEnd = addDays(weekStart, 6);

  const load = useCallback(async () => {
    setLoading(true);
    const [ev, g, ab, r] = await Promise.all([
      sb.from("calendar_events").select("*").gte("event_date", ymd(weekStart)).lte("event_date", ymd(weekEnd)).order("start_time"),
      sb.from("goalies").select("id,full_name,last_name,category,extra_categories,club_id").is("merged_into", null).order("full_name"),
      sb.from("absences").select("goalie_id,date_from,date_to,reason").lte("date_from", ymd(weekEnd)).gte("date_to", ymd(weekStart)),
      sb.from("category_default_roster").select("category,goalie_id,for_training,for_match"),
    ]);
    const evs = (ev.data || []).filter((e: Row) => TRAIN.includes(e.event_type) && (!allowedCats || catOk(e.category)));
    setEvents(evs);
    setGoalies((g.data || []).filter(inScope));
    setAbsences(ab.data || []);
    setCdr(r.data || []);
    const ids = evs.map((e: Row) => e.id);
    if (ids.length) {
      const { data: ex } = await sb.from("goalie_event_excl").select("goalie_id,event_id").in("event_id", ids);
      setExcl(new Set((ex || []).map((x: Row) => x.goalie_id + "|" + x.event_id)));
    } else setExcl(new Set());
    setLoading(false);
  }, [weekStart]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
  }, [load]);

  // Appartenenza dal roster di gruppo (category_default_roster):
  // allenamenti → for_training, partite → for_match.
  // Eccezione GA (goalie academy di fascia, es. "U16 GA"): tutti i
  // portieri del club della stessa fascia d'età, non il roster di gruppo.
  const catGoalies = (e: Row): Row[] => {
    if (e.goalie_id) return goalies.filter((g) => g.id === e.goalie_id);
    if (!e.category) return [];
    if (/\bGA\b/i.test(e.category) && e.event_type !== "partita") {
      const age = (e.category.match(/U\d+/i) || [])[0];
      if (!age) return [];
      const a = age.toUpperCase();
      return goalies.filter((g) => g.club_id && (g.category || "").toUpperCase().startsWith(a));
    }
    const field = e.event_type === "partita" ? "for_match" : "for_training";
    const ids = new Set(cdr.filter((r) => r.category === e.category && r[field]).map((r) => r.goalie_id));
    return goalies.filter((g) => ids.has(g.id));
  };

  const absOn = (gid: string, ds: string) =>
    absences.find((a) => a.goalie_id === gid && a.date_from <= ds && a.date_to >= ds);

  async function toggle(gid: string, eventId: string) {
    const key = gid + "|" + eventId;
    const isAbsent = excl.has(key);
    if (isAbsent) {
      const { error } = await sb.from("goalie_event_excl").delete().eq("goalie_id", gid).eq("event_id", eventId);
      if (error) { alert(error.message); return; }
      setExcl((p) => { const s = new Set(p); s.delete(key); return s; });
    } else {
      const { error } = await sb.from("goalie_event_excl").insert({ owner_id: userId, goalie_id: gid, event_id: eventId });
      if (error) { alert(error.message); return; }
      setExcl((p) => new Set(p).add(key));
    }
  }

  const allCats = [...new Set(goalies.flatMap((g: Row) => [g.category, ...(g.extra_categories || [])]).filter(Boolean))].sort();
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(weekStart, i);
    const ds = ymd(d);
    return { d, ds, events: events.filter((e) => e.event_date === ds && (!fCat || e.category === fCat)) };
  }).filter((x) => x.events.length);

  const todayS = ymd(new Date());

  return (
    <section>
      <div className="card">
        <div className="seg">
          <button className={view === "marca" ? "active" : ""} onClick={() => setView("marca")}>✓ Marca presenze</button>
          <button className={view === "matrice" ? "active" : ""} onClick={() => setView("matrice")}>▦ Matrice</button>
        </div>
      </div>

      {view === "matrice" ? (
        <PresenzeMatrix allowedCats={allowedCats} />
      ) : (
      <>
      <div className="card">
        <div className="weeknav">
          <button className="btn ghost sm" onClick={() => setWeekStart(addDays(weekStart, -7))}>←</button>
          <button className="btn ghost sm" onClick={() => setWeekStart(startOfWeek(new Date()))}>Oggi</button>
          <button className="btn ghost sm" onClick={() => setWeekStart(addDays(weekStart, 7))}>→</button>
          <span className="wk">{weekStart.getDate()} {MONTHS[weekStart.getMonth()]} – {weekEnd.getDate()} {MONTHS[weekEnd.getMonth()]}</span>
          <div style={{ flex: 1 }} />
          <label className="fld">Categoria
            <select value={fCat} onChange={(e) => setFCat(e.target.value)}>
              <option value="">— tutte —</option>
              {allCats.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <p className="muted" style={{ fontSize: 12, margin: "8px 0 0" }}>
          Segna chi era <b>assente</b> a ogni sessione (default: tutti presenti). L&apos;assenza dall&apos;evento
          esclude il portiere da quell&apos;allenamento anche nella sua app.
        </p>
      </div>

      {loading && <p className="muted">Caricamento…</p>}
      {!loading && days.length === 0 && <div className="card muted">Nessun allenamento o partita in questa settimana.</div>}

      {days.map((day) => (
        <div key={day.ds} className="card">
          <h3 style={{ margin: "0 0 10px" }}>
            {DOW[day.d.getDay()]} {day.d.getDate()} {MONTHS[day.d.getMonth()]}
            {day.ds === todayS && <span className="pill t-partita" style={{ marginLeft: 6 }}>oggi</span>}
          </h3>
          {day.events.map((e) => {
            const gs = catGoalies(e);
            return (
              <div key={e.id} style={{ marginBottom: 12, paddingBottom: 10, borderBottom: "1px solid var(--line-soft)" }}>
                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>
                  {(e.start_time || "").slice(0, 5)} · {e.title || e.category || e.event_type}{" "}
                  <span className={"pill t-" + e.event_type}>{e.event_type}</span>
                  {e.category ? <span className="muted" style={{ fontSize: 12 }}> · {e.category}</span> : null}
                </div>
                {gs.length === 0 ? (
                  <span className="muted" style={{ fontSize: 12 }}>Nessun portiere per questa categoria.</span>
                ) : (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {gs.map((g) => {
                      const key = g.id + "|" + e.id;
                      const absent = excl.has(key);
                      const ab = absOn(g.id, e.event_date);
                      return (
                        <button
                          key={g.id}
                          onClick={() => toggle(g.id, e.id)}
                          title={ab ? "Assenza: " + ab.reason : ""}
                          style={{
                            width: "auto",
                            border: "1px solid " + (absent ? "var(--line)" : "var(--ok)"),
                            background: absent ? "var(--panel2)" : "rgba(57,192,138,.14)",
                            color: absent ? "var(--mut)" : "var(--ink)",
                            borderRadius: 999,
                            padding: "5px 12px",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                            opacity: absent ? 0.7 : 1,
                            textDecoration: absent ? "line-through" : "none",
                          }}
                        >
                          {g.full_name || g.last_name}
                          {ab ? " ✈" : ""}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
      </>
      )}
    </section>
  );
}
