"use client";

/* ============================================================
   Allenamenti ghiaccio (assistente) — sola lettura.
   Mostra gli allenamenti (event_type='allenamento') del club,
   da oggi in avanti, con i portieri del gruppo (for_training).
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { DOW, MONTHS, ymd, addDays } from "@/lib/dates";
import { sb } from "./sb";

type Row = any;

export function IceTrainings({ clubId }: { clubId: string }) {
  const [events, setEvents] = useState<Row[]>([]);
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [cdr, setCdr] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const from = ymd(new Date());
    const to = ymd(addDays(new Date(), 60));
    const [ev, g, r] = await Promise.all([
      sb.from("calendar_events")
        .select("id,event_date,event_type,category,title,start_time,end_time,location,goalie_id")
        .eq("club_id", clubId).eq("event_type", "allenamento")
        .gte("event_date", from).lte("event_date", to)
        .order("event_date").order("start_time"),
      sb.from("goalies").select("id,full_name,last_name").is("merged_into", null),
      sb.from("category_default_roster").select("category,goalie_id,for_training"),
    ]);
    setEvents(ev.data || []);
    setGoalies(g.data || []);
    setCdr(r.data || []);
    setLoading(false);
  }, [clubId]);

  useEffect(() => { load(); }, [load]);

  const sessionGoalies = (e: Row): Row[] => {
    if (e.goalie_id) return goalies.filter((g) => g.id === e.goalie_id);
    if (!e.category) return [];
    if (/\bGA\b/i.test(e.category)) return []; // GA: gruppo ampio, non elencato qui
    const ids = new Set(cdr.filter((r) => r.category === e.category && r.for_training).map((r) => r.goalie_id));
    return goalies.filter((g) => ids.has(g.id));
  };

  // raggruppa per giorno
  const byDay: Record<string, Row[]> = {};
  for (const e of events) (byDay[e.event_date] ||= []).push(e);
  const days = Object.keys(byDay).sort();
  const todayS = ymd(new Date());

  return (
    <section>
      <div className="card">
        <h3 style={{ margin: 0 }}>Allenamenti ghiaccio</h3>
        <p className="muted" style={{ fontSize: 12, margin: "6px 0 0" }}>
          I prossimi allenamenti su ghiaccio del club. Vista di sola lettura.
        </p>
      </div>

      {loading && <p className="muted">Caricamento…</p>}
      {!loading && days.length === 0 && <div className="card muted">Nessun allenamento ghiaccio in programma.</div>}

      {days.map((ds) => {
        const d = new Date(ds + "T00:00:00");
        return (
          <div key={ds} className="card">
            <h3 style={{ margin: "0 0 10px" }}>
              {DOW[d.getDay()]} {d.getDate()} {MONTHS[d.getMonth()]}
              {ds === todayS && <span className="pill t-partita" style={{ marginLeft: 6 }}>oggi</span>}
            </h3>
            {byDay[ds].map((e) => {
              const gs = sessionGoalies(e);
              return (
                <div key={e.id} style={{ marginBottom: 12, paddingBottom: 10, borderBottom: "1px solid var(--line-soft)" }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>
                    {(e.start_time || "").slice(0, 5)}{e.end_time ? "–" + e.end_time.slice(0, 5) : ""} · {e.title || e.category || "Allenamento"}
                    {e.category ? <span className="muted" style={{ fontSize: 12 }}> · {e.category}</span> : null}
                    {e.location ? <span className="muted" style={{ fontSize: 12 }}> · {e.location}</span> : null}
                  </div>
                  {gs.length > 0 && (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                      {gs.map((g) => (
                        <span key={g.id} className="pill" style={{ fontSize: 11 }}>{g.full_name || g.last_name}</span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
    </section>
  );
}
