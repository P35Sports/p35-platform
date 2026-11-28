"use client";

/* ============================================================
   Partite / convocazioni (coach).
   Per ogni partita della settimana, seleziona i convocati
   (goalie_event_incl). Un convocato viene auto-escluso dagli
   allenamenti dello stesso giorno (goalie_event_excl).
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { DOW, MONTHS, ymd, addDays, startOfWeek } from "@/lib/dates";
import { sb } from "./sb";

type Row = any;

export function Partite({ userId }: { userId: string }) {
  const [weekStart, setWeekStart] = useState<Date>(startOfWeek(new Date()));
  const [events, setEvents] = useState<Row[]>([]);
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [incl, setIncl] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const weekEnd = addDays(weekStart, 6);

  const load = useCallback(async () => {
    setLoading(true);
    const [ev, g] = await Promise.all([
      sb.from("calendar_events").select("id,event_date,event_type,category,goalie_id,title,opponent,start_time,location").gte("event_date", ymd(weekStart)).lte("event_date", ymd(weekEnd)).order("start_time"),
      sb.from("goalies").select("id,full_name,last_name,category,extra_categories").is("merged_into", null).order("full_name"),
    ]);
    setEvents(ev.data || []);
    setGoalies(g.data || []);
    const gameIds = (ev.data || []).filter((e: Row) => e.event_type === "partita").map((e: Row) => e.id);
    if (gameIds.length) {
      const { data: inc } = await sb.from("goalie_event_incl").select("goalie_id,event_id").in("event_id", gameIds);
      setIncl(new Set((inc || []).map((x: Row) => x.goalie_id + "|" + x.event_id)));
    } else setIncl(new Set());
    setLoading(false);
  }, [weekStart]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const games = events.filter((e) => e.event_type === "partita");
  const catGoalies = (e: Row): Row[] => {
    if (e.goalie_id) return goalies.filter((g) => g.id === e.goalie_id);
    if (!e.category) return goalies;
    return goalies.filter((g) => g.category === e.category || (g.extra_categories || []).includes(e.category));
  };
  const sameDayTrainings = (game: Row): Row[] =>
    events.filter((e) => e.event_date === game.event_date && ["allenamento", "palestra"].includes(e.event_type));

  async function toggle(g: Row, game: Row) {
    const key = g.id + "|" + game.id;
    const isConv = incl.has(key);
    if (isConv) {
      await sb.from("goalie_event_incl").delete().eq("goalie_id", g.id).eq("event_id", game.id);
      // togli le esclusioni auto dagli allenamenti dello stesso giorno
      const tr = sameDayTrainings(game).map((e) => e.id);
      if (tr.length) await sb.from("goalie_event_excl").delete().eq("goalie_id", g.id).in("event_id", tr);
      setIncl((p) => { const s = new Set(p); s.delete(key); return s; });
    } else {
      const { error } = await sb.from("goalie_event_incl").insert({ owner_id: userId, goalie_id: g.id, event_id: game.id });
      if (error) { alert(error.message); return; }
      // auto-escludi dagli allenamenti dello stesso giorno (delete+insert idempotente)
      const tr = sameDayTrainings(game);
      for (const e of tr) {
        await sb.from("goalie_event_excl").delete().eq("goalie_id", g.id).eq("event_id", e.id);
        await sb.from("goalie_event_excl").insert({ owner_id: userId, goalie_id: g.id, event_id: e.id });
      }
      setIncl((p) => new Set(p).add(key));
    }
  }

  const todayS = ymd(new Date());

  return (
    <section>
      <div className="card">
        <div className="weeknav">
          <button className="btn ghost sm" onClick={() => setWeekStart(addDays(weekStart, -7))}>←</button>
          <button className="btn ghost sm" onClick={() => setWeekStart(startOfWeek(new Date()))}>Oggi</button>
          <button className="btn ghost sm" onClick={() => setWeekStart(addDays(weekStart, 7))}>→</button>
          <span className="wk">{weekStart.getDate()} {MONTHS[weekStart.getMonth()]} – {weekEnd.getDate()} {MONTHS[weekEnd.getMonth()]}</span>
        </div>
        <p className="muted" style={{ fontSize: 12, margin: "8px 0 0" }}>
          Scegli i <b>convocati</b> per ogni partita. Un convocato viene automaticamente escluso dagli allenamenti
          dello stesso giorno.
        </p>
      </div>

      {loading && <p className="muted">Caricamento…</p>}
      {!loading && games.length === 0 && <div className="card muted">Nessuna partita in questa settimana.</div>}

      {games.map((game) => {
        const gs = catGoalies(game);
        const convCount = gs.filter((g) => incl.has(g.id + "|" + game.id)).length;
        return (
          <div key={game.id} className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
              <h3 style={{ margin: 0 }}>
                {DOW[new Date(game.event_date + "T00:00:00").getDay()]} {parseInt(game.event_date.slice(8))} · {game.title || (game.opponent ? "vs " + game.opponent : "Partita")}
                {game.event_date === todayS && <span className="pill t-partita" style={{ marginLeft: 6 }}>oggi</span>}
              </h3>
              <span className="muted" style={{ fontSize: 12 }}>
                {(game.start_time || "").slice(0, 5)}{game.category ? " · " + game.category : ""}{game.location ? " · " + game.location : ""} — {convCount} convocati
              </span>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
              {gs.length === 0 && <span className="muted" style={{ fontSize: 12 }}>Nessun portiere per questa categoria.</span>}
              {gs.map((g) => {
                const conv = incl.has(g.id + "|" + game.id);
                return (
                  <button
                    key={g.id}
                    onClick={() => toggle(g, game)}
                    style={{
                      width: "auto",
                      border: "1px solid " + (conv ? "var(--gold)" : "var(--line)"),
                      background: conv ? "rgba(201,165,100,.16)" : "var(--panel2)",
                      color: conv ? "var(--gold)" : "var(--mut)",
                      borderRadius: 999,
                      padding: "6px 13px",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {conv ? "✓ " : ""}{g.full_name || g.last_name}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </section>
  );
}
