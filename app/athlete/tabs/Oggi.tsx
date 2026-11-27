"use client";

import { useMemo } from "react";
import { DOW, MONTHS, ymd, addDays } from "@/lib/dates";
import { isMinor } from "@/lib/dates";
import {
  type Data,
  type Row,
  myEvents,
  schoolEvents,
  absenceOn,
  reasonKind,
} from "../shared";
import { EvRow } from "../EvRow";

export function OggiTab({ data, goDiario }: { data: Data; goDiario: () => void }) {
  const { G, ALOGS } = data;
  const now = new Date();
  const ds = ymd(now);

  const logSet = useMemo(() => new Set(ALOGS.map((l: Row) => l.log_date)), [ALOGS]);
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

  const todayEvents = myEvents(ds, data)
    .concat(schoolEvents(now, data))
    .sort((a: Row, b: Row) => (a.start_time || "").localeCompare(b.start_time || ""));
  const todAbs = absenceOn(ds, data);

  const weekBlocks: { label: string; abs?: Row; evs: Row[] }[] = [];
  for (let i = 1; i <= 6; i++) {
    const d = addDays(now, i);
    const dd = ymd(d);
    const evs = myEvents(dd, data)
      .concat(schoolEvents(d, data))
      .sort((a: Row, b: Row) => (a.start_time || "").localeCompare(b.start_time || ""));
    if (evs.length)
      weekBlocks.push({
        label: `${DOW[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`,
        abs: absenceOn(dd, data),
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
          {todayEvents.map((e: Row, i: number) => (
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
            {b.evs.map((e: Row, j: number) => (
              <EvRow key={j} e={e} absented={!!b.abs} />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
