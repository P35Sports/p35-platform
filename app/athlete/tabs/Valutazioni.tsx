"use client";

import { useEffect, useState } from "react";
import { DOWS, ymd, parseYMD } from "@/lib/dates";
import { type Data, type Row } from "../shared";
import { sb } from "../sb";
import { LineChart } from "../charts";

export function ValutazioniTab({ data }: { data: Data }) {
  const { G, EVENTS } = data;
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    sb.from("session_coach_ratings")
      .select("*")
      .eq("goalie_id", G.id)
      .order("session_date", { ascending: true })
      .then(({ data: d }: { data: Row[] | null }) => {
        if (!active) return;
        setRows(d || []);
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [G.id]);

  if (loaded && rows.length === 0) {
    return (
      <section>
        <div className="card">
          <h2 style={{ margin: "0 0 4px" }}>Le mie valutazioni</h2>
          <p className="muted" style={{ textAlign: "center", padding: "20px 0" }}>
            Nessuna valutazione ancora ricevuta.
          </p>
        </div>
      </section>
    );
  }

  const avg = (k: string, src: Row[]) => {
    const v = src.map((r) => r[k]).filter((x) => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const d30 = new Date();
  d30.setDate(d30.getDate() - 30);
  const d30s = ymd(d30);
  const recent = rows.filter((r) => r.session_date >= d30s);
  const fmt = (v: number | null) => (v == null ? "—" : v.toFixed(1));

  const last20 = rows.slice(-20);
  const labels = last20.map((r) => {
    const d = parseYMD(r.session_date);
    return d.getDate() + "/" + (d.getMonth() + 1);
  });

  const evById: Record<string, Row> = {};
  EVENTS.forEach((e: Row) => (evById[e.id] = e));
  const byDay: Record<string, Row[]> = {};
  rows
    .slice()
    .reverse()
    .forEach((r) => {
      (byDay[r.session_date] = byDay[r.session_date] || []).push(r);
    });

  const cell = (label: string, v: Row, col: string) => (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "3px 9px",
        background: col + "22",
        border: "1px solid " + col,
        borderRadius: 12,
        fontSize: 12,
        margin: "2px 4px 2px 0",
      }}
    >
      <span className="muted" style={{ fontSize: 10 }}>{label}</span>
      <b style={{ color: col }}>{v == null ? "—" : v}</b>
    </span>
  );

  return (
    <section>
      <div className="card">
        <h2 style={{ margin: "0 0 4px" }}>Le mie valutazioni</h2>
        <p className="muted" style={{ fontSize: 13, margin: "0 0 14px" }}>
          I voti che il tuo allenatore ti ha dato dopo ogni sessione.
        </p>
        <div className="kpis">
          <div className="kpi"><div className="k">💪 Impegno (30gg)</div><div className="v" style={{ color: "#3fcf96" }}>{fmt(avg("effort", recent))}</div></div>
          <div className="kpi"><div className="k">🔥 Intensità (30gg)</div><div className="v" style={{ color: "#e0a23c" }}>{fmt(avg("intensity", recent))}</div></div>
          <div className="kpi"><div className="k">🥅 Tecnica (30gg)</div><div className="v" style={{ color: "#35b0e6" }}>{fmt(avg("technical", recent))}</div></div>
          <div className="kpi"><div className="k">📝 Sessioni totali</div><div className="v">{rows.length}</div></div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 8px" }}>Andamento ultime 20 sessioni</h3>
        <LineChart
          labels={labels}
          yMin={1}
          yMax={5}
          yStep={1}
          datasets={[
            { label: "Impegno", data: last20.map((r) => r.effort), borderColor: "#3fcf96", backgroundColor: "#3fcf9633", tension: 0.3, pointRadius: 3 },
            { label: "Intensità", data: last20.map((r) => r.intensity), borderColor: "#e0a23c", backgroundColor: "#e0a23c33", tension: 0.3, pointRadius: 3 },
            { label: "Tecnica", data: last20.map((r) => r.technical), borderColor: "#35b0e6", backgroundColor: "#35b0e633", tension: 0.3, pointRadius: 3 },
          ]}
        />
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 8px" }}>Storico</h3>
        {Object.keys(byDay).map((ds) => {
          const d = parseYMD(ds);
          return (
            <div key={ds}>
              <div style={{ margin: "12px 0 4px" }}>
                <b style={{ fontSize: 12 }}>
                  {DOWS[d.getDay()]} {d.getDate()}/{d.getMonth() + 1}/{d.getFullYear()}
                </b>
              </div>
              {byDay[ds].map((r, i) => {
                const ev = evById[r.event_id];
                const evLbl = ev ? ev.title || ev.category || ev.event_type : "Sessione";
                return (
                  <div key={i} className="ev" style={{ flexDirection: "column", alignItems: "flex-start", gap: 6 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>
                      {evLbl}
                      {ev && ev.start_time && (
                        <span className="muted" style={{ fontSize: 11 }}> · {ev.start_time.slice(0, 5)}</span>
                      )}
                    </div>
                    <div>
                      {cell("💪 Imp.", r.effort, "#3fcf96")}
                      {cell("🔥 Int.", r.intensity, "#e0a23c")}
                      {cell("🥅 Tec.", r.technical, "#35b0e6")}
                    </div>
                    {r.note && (
                      <div className="muted" style={{ fontSize: 12, fontStyle: "italic" }}>« {r.note} »</div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}
