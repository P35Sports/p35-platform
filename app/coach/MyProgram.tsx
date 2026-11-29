"use client";

/* Il mio programma (coach) — agenda eventi per intervallo di date (sola lettura). */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { DOW, MONTHS, ymd, addDays, parseYMD } from "@/lib/dates";
import { sb } from "./sb";

type Row = any;

export function MyProgram({ allowedCats = null }: { allowedCats?: string[] | null }) {
  const [from, setFrom] = useState(ymd(new Date()));
  const [to, setTo] = useState(ymd(addDays(new Date(), 7)));
  const [events, setEvents] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await sb
      .from("calendar_events")
      .select("*")
      .gte("event_date", from)
      .lte("event_date", to)
      .order("event_date")
      .order("start_time");
    const scoped = (data || []).filter((e: Row) => !allowedCats || (!!e.category && allowedCats.includes(e.category)));
    setEvents(scoped);
    setLoading(false);
  }, [from, to, allowedCats]);

  useEffect(() => { load(); }, [load]);

  function preset(days: number) {
    setFrom(ymd(new Date()));
    setTo(ymd(addDays(new Date(), days)));
  }

  const byDay: Record<string, Row[]> = {};
  events.forEach((e) => (byDay[e.event_date] = byDay[e.event_date] || []).push(e));
  const dayKeys = Object.keys(byDay).sort();

  return (
    <section>
      <div className="card">
        <div className="toolbar">
          <label className="fld">Dal<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="fld">Al<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <button className="btn ghost sm" onClick={() => preset(0)}>Oggi</button>
          <button className="btn ghost sm" onClick={() => preset(7)}>Settimana</button>
          <button className="btn ghost sm" onClick={() => preset(30)}>Mese</button>
          <div style={{ flex: 1 }} />
          <span className="muted" style={{ fontSize: 12 }}>{events.length} eventi</span>
        </div>
      </div>

      {loading ? (
        <p className="muted">Caricamento…</p>
      ) : dayKeys.length === 0 ? (
        <div className="card muted">Nessun evento nell&apos;intervallo.</div>
      ) : (
        dayKeys.map((ds) => {
          const d = parseYMD(ds);
          return (
            <div key={ds} className="card">
              <h3 style={{ margin: "0 0 8px" }}>{DOW[d.getDay()]} {d.getDate()} {MONTHS[d.getMonth()]}</h3>
              {byDay[ds].map((e) => (
                <div key={e.id} className={"ev e-" + e.event_type}>
                  <div className="tm">{(e.start_time || "").slice(0, 5)}{e.end_time ? "–" + e.end_time.slice(0, 5) : ""}</div>
                  <div style={{ flex: 1 }}>
                    <div className="ti">{e.title || e.category || e.event_type}</div>
                    <div className="meta">
                      <span className={"pill t-" + e.event_type}>{e.event_type}</span>
                      {e.category ? <span style={{ color: "var(--gold)", fontWeight: 700 }}> · {e.category}</span> : null}
                      {e.location ? " · " + e.location : ""}
                      {e.source === "atleta" ? " · (atleta)" : ""}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          );
        })
      )}
    </section>
  );
}
