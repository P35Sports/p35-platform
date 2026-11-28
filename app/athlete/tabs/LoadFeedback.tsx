"use client";

// Loop di ritorno del diario: cosa l'atleta vede subito dopo aver compilato.
// Carico (sRPE) da session_feedback + readiness da daily_logs. Nessun DB change.
import { useEffect, useState } from "react";
import { ymd, addDays, DOWS, MONTHS, parseYMD } from "@/lib/dates";
import { type Data, type Row } from "../shared";
import { sb } from "../sb";

const SRPE = (s: Row): number => (s.srpe != null ? s.srpe : (s.rpe || 0) * (s.duration_min || 0));

export function LoadFeedback({ data }: { data: Data }) {
  const { G, SESS, ALOGS } = data;
  const [readiness7, setReadiness7] = useState<(number | null)[]>([]);
  const [coachNotes, setCoachNotes] = useState<Row[]>([]);

  // readiness + note del coach, ultimi 14 giorni (rifetch dopo un salvataggio)
  useEffect(() => {
    let active = true;
    const from = ymd(addDays(new Date(), -14));
    sb.from("daily_logs")
      .select("log_date,readiness,coach_comment")
      .eq("goalie_id", G.id)
      .gte("log_date", from)
      .order("log_date", { ascending: false })
      .then(({ data: d }: { data: Row[] | null }) => {
        if (!active) return;
        const rows = d || [];
        const map: Record<string, number> = {};
        rows.forEach((r) => {
          if (r.readiness != null) map[r.log_date] = r.readiness;
        });
        const now = new Date();
        setReadiness7(Array.from({ length: 7 }, (_, i) => map[ymd(addDays(now, -(6 - i)))] ?? null));
        setCoachNotes(rows.filter((r) => r.coach_comment && r.coach_comment.trim()).slice(0, 5));
      });
    return () => {
      active = false;
    };
  }, [G.id, ALOGS.length]);

  // carico giornaliero da session_feedback
  const now = new Date();
  const dayLoad = (d: Date): number => {
    const ds = ymd(d);
    return SESS.filter((s) => s.session_date === ds).reduce((a, s) => a + SRPE(s), 0);
  };

  const last14 = Array.from({ length: 14 }, (_, i) => {
    const d = addDays(now, -(13 - i));
    return { d, load: dayLoad(d) };
  });
  const maxLoad = Math.max(1, ...last14.map((x) => x.load));

  const sumRange = (startBack: number, days: number) =>
    Array.from({ length: days }, (_, i) => dayLoad(addDays(now, -(startBack + i)))).reduce((a, b) => a + b, 0);

  const week0 = sumRange(0, 7);
  const week1 = sumRange(7, 7);
  const weekDelta = week1 > 0 ? Math.round(((week0 - week1) / week1) * 100) : null;

  const acute = week0 / 7;
  const chronic = sumRange(0, 28) / 28;
  const acwr = chronic > 0 ? acute / chronic : null;

  let acwrStatus = { label: "—", color: "var(--mut)" };
  if (acwr != null) {
    if (acwr > 1.5) acwrStatus = { label: "carico molto alto", color: "#ef5a4d" };
    else if (acwr > 1.3) acwrStatus = { label: "carico in salita", color: "var(--warn)" };
    else if (acwr < 0.8) acwrStatus = { label: "scarico", color: "var(--ice)" };
    else acwrStatus = { label: "in equilibrio", color: "var(--ok)" };
  }

  const readyVals = readiness7.filter((x): x is number => x != null);
  const readyAvg = readyVals.length ? readyVals.reduce((a, b) => a + b, 0) / readyVals.length : null;

  const hasData = SESS.length > 0 || readyVals.length > 0;
  if (!hasData) return null;

  return (
    <div className="card">
      <h3 style={{ margin: "0 0 10px" }}>Il tuo carico</h3>

      {/* barre 14 giorni */}
      <div style={{ display: "flex", gap: 4, alignItems: "flex-end", height: 72, marginBottom: 4 }}>
        {last14.map((x, i) => {
          const h = Math.round((x.load / maxLoad) * 68);
          const isToday = i === 13;
          return (
            <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", height: "100%" }}>
              <div
                title={`${x.load} sRPE`}
                style={{
                  height: Math.max(2, h),
                  background: isToday ? "var(--gold)" : "var(--ice)",
                  borderRadius: "3px 3px 0 0",
                  opacity: x.load === 0 ? 0.25 : 1,
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="muted" style={{ fontSize: 10, display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
        <span>14 giorni fa</span>
        <span>oggi</span>
      </div>

      <div className="kpis">
        <div className="kpi">
          <div className="k">Questa settimana</div>
          <div className="v" style={{ fontSize: 20 }}>
            {Math.round(week0)}
            {weekDelta != null && (
              <span style={{ fontSize: 12, marginLeft: 6, color: weekDelta > 0 ? "var(--warn)" : "var(--ok)" }}>
                {weekDelta > 0 ? "▲" : weekDelta < 0 ? "▼" : ""} {Math.abs(weekDelta)}%
              </span>
            )}
          </div>
          <div className="muted" style={{ fontSize: 10 }}>sRPE, vs settimana scorsa</div>
        </div>
        <div className="kpi">
          <div className="k">Rapporto acuto/cronico</div>
          <div className="v" style={{ fontSize: 20, color: acwrStatus.color }}>{acwr != null ? acwr.toFixed(2) : "—"}</div>
          <div className="muted" style={{ fontSize: 10, color: acwrStatus.color }}>{acwrStatus.label}</div>
        </div>
      </div>

      {acwr != null && acwr > 1.3 && (
        <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: "var(--radius-sm)", background: "rgba(226,178,60,.12)", border: "1px solid var(--warn)", fontSize: 13 }}>
          Il tuo carico sta salendo in fretta rispetto alle ultime settimane. Occhio al recupero e al sonno.
        </div>
      )}

      {readyAvg != null && (
        <div style={{ marginTop: 12 }}>
          <div className="muted" style={{ fontSize: 11, marginBottom: 6 }}>Readiness ultimi 7 giorni (media {readyAvg.toFixed(1)}/5)</div>
          <div style={{ display: "flex", gap: 4 }}>
            {readiness7.map((r, i) => {
              const d = addDays(now, -(6 - i));
              return (
                <div key={i} style={{ flex: 1, textAlign: "center" }}>
                  <div
                    style={{
                      height: 24,
                      borderRadius: 6,
                      background: r == null ? "var(--panel2)" : r >= 4 ? "var(--ok)" : r >= 3 ? "var(--warn)" : "var(--game)",
                      opacity: r == null ? 0.4 : 1,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 11,
                      fontWeight: 700,
                      color: "#0b1013",
                    }}
                  >
                    {r ?? ""}
                  </div>
                  <div className="muted" style={{ fontSize: 9, marginTop: 2 }}>{DOWS[d.getDay()]}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {coachNotes.length > 0 && (
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line-soft)" }}>
          <div className="muted" style={{ fontSize: 11, marginBottom: 8 }}>💬 Dal tuo coach</div>
          {coachNotes.map((n) => {
            const d = parseYMD(n.log_date);
            return (
              <div
                key={n.log_date}
                style={{
                  background: "rgba(201,165,100,.1)",
                  border: "1px solid var(--line)",
                  borderRadius: "var(--radius-sm)",
                  padding: "8px 11px",
                  marginBottom: 6,
                }}
              >
                <div className="muted" style={{ fontSize: 10, marginBottom: 2 }}>
                  {DOWS[d.getDay()]} {d.getDate()} {MONTHS[d.getMonth()]}
                </div>
                <div style={{ fontSize: 13 }}>{n.coach_comment}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
