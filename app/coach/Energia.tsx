"use client";

/* ============================================================
   Energia (coach) — carico e benessere degli atleti.
   Il coach legge daily_logs + session_feedback dei propri portieri
   (owner_id impostato dal trigger set_owner_from_goalie). Nessun DB change.
   Fetta 1: vista settimana/mese, KPI, grafico carico, tabella giornaliera.
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { DOW, MONTHS, MONTHS_FULL, ymd, addDays, startOfWeek, parseYMD } from "@/lib/dates";
import { sb } from "./sb";
import "@/app/athlete/charts"; // registra scale/elementi base (line/point/radial…)
import { Chart as ChartJS, BarController, LineController, BarElement } from "chart.js";
import { Chart as RCChart } from "react-chartjs-2";

// Il componente generico <Chart> richiede i controller registrati, non solo gli elementi.
ChartJS.register(BarController, LineController, BarElement);

type Row = any;
const SRPE = (s: Row): number => (s.srpe != null ? s.srpe : (s.rpe || 0) * (s.duration_min || 0));

export function Energia({ allowedCats = null }: { allowedCats?: string[] | null }) {
  const inScope = (g: Row) => !allowedCats || allowedCats.includes(g.category) || (g.extra_categories || []).some((c: string) => allowedCats!.includes(c));
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [sess, setSess] = useState<Row[]>([]);
  const [logs, setLogs] = useState<Row[]>([]);
  const [abs, setAbs] = useState<Row[]>([]);
  const [gid, setGid] = useState("");
  const [ratings, setRatings] = useState<Row[]>([]);
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [fCat, setFCat] = useState("");
  const [period, setPeriod] = useState<"week" | "month">("week");
  const [anchor, setAnchor] = useState<Date>(new Date());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [g, sf, dl, ab] = await Promise.all([
        sb.from("goalies").select("id,full_name,last_name,category,extra_categories,plan_roster,is_own").is("merged_into", null).order("full_name"),
        sb.from("session_feedback").select("goalie_id,session_date,srpe,rpe,duration_min"),
        sb.from("daily_logs").select("id,goalie_id,log_date,readiness,sleep_hours,sleep_quality,energy_morning,energy_evening,notes,coach_comment"),
        sb.from("absences").select("goalie_id,date_from,date_to,reason"),
      ]);
      setGoalies((g.data || []).filter(inScope));
      setSess(sf.data || []);
      setLogs(dl.data || []);
      setAbs(ab.data || []);
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (!gid) { setRatings([]); return; }
    sb.from("session_coach_ratings").select("session_date,effort,intensity,technical,note,owner_id").eq("goalie_id", gid).order("session_date", { ascending: false })
      .then(({ data }: { data: Row[] | null }) => setRatings(data || []));
  }, [gid]);

  const range = useMemo(() => {
    if (period === "week") {
      const s = startOfWeek(anchor);
      return { start: s, end: addDays(s, 6), label: `${s.getDate()} ${MONTHS[s.getMonth()]} – ${addDays(s, 6).getDate()} ${MONTHS[addDays(s, 6).getMonth()]}` };
    }
    const s = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const e = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    return { start: s, end: e, label: `${MONTHS_FULL[s.getMonth()]} ${s.getFullYear()}` };
  }, [period, anchor]);

  const days: string[] = useMemo(() => {
    const out: string[] = [];
    for (let d = new Date(range.start); d <= range.end; d = addDays(d, 1)) out.push(ymd(d));
    return out;
  }, [range]);

  const srpeDay = (ds: string) => sess.filter((s) => s.goalie_id === gid && s.session_date === ds).reduce((a, s) => a + SRPE(s), 0);
  const logDay = (ds: string) => logs.find((l) => l.goalie_id === gid && l.log_date === ds);
  const absDay = (ds: string) => abs.find((a) => a.goalie_id === gid && a.date_from <= ds && a.date_to >= ds);

  async function saveComment(log: Row, text: string) {
    const val = text.trim() || null;
    if (val === (log.coach_comment || null)) return;
    const { error } = await sb
      .from("daily_logs")
      .update({ coach_comment: val, coach_comment_at: new Date().toISOString() })
      .eq("id", log.id);
    if (error) { alert(error.message); return; }
    setLogs((prev) => prev.map((l) => (l.id === log.id ? { ...l, coach_comment: val } : l)));
  }

  function shift(dir: number) {
    const a = new Date(anchor);
    if (period === "week") a.setDate(a.getDate() + 7 * dir);
    else a.setMonth(a.getMonth() + dir);
    setAnchor(a);
  }

  const avg = (arr: (number | null | undefined)[]) => {
    const v = arr.filter((x): x is number => x != null && !isNaN(x as number));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };

  // KPI
  const periodLoad = days.reduce((a, ds) => a + srpeDay(ds), 0);
  const now = new Date();
  const loadLastN = (n: number) =>
    Array.from({ length: n }, (_, i) => srpeDay(ymd(addDays(now, -i)))).reduce((a, b) => a + b, 0);
  const acute = loadLastN(7);
  const chronicAvg = loadLastN(28) / 28;
  const acwr = chronicAvg > 0 ? acute / 7 / chronicAvg : null;
  const periodLogs = days.map(logDay).filter(Boolean);
  const rdy = avg(periodLogs.map((l) => l.readiness));
  const slp = avg(periodLogs.map((l) => (l.sleep_hours != null ? Number(l.sleep_hours) : null)));

  let acwrColor = "var(--mut)", acwrLabel = "dati insuff.";
  if (acwr != null) {
    if (acwr > 1.6) { acwrColor = "#ef5a4d"; acwrLabel = "sovraccarico"; }
    else if (acwr > 1.35) { acwrColor = "var(--warn)"; acwrLabel = "caricamento"; }
    else if (acwr < 0.85) { acwrColor = "var(--ice)"; acwrLabel = "scarico"; }
    else { acwrColor = "var(--ok)"; acwrLabel = "ottimale"; }
  }

  const chartLabels = days.map((ds) => {
    const d = parseYMD(ds);
    return (period === "week" ? DOW[d.getDay()].slice(0, 3) + " " : "") + d.getDate();
  });
  const chartLoad = days.map((ds) => srpeDay(ds));
  const chartReadiness = days.map((ds) => { const l = logDay(ds); return l && l.readiness != null ? Number(l.readiness) : null; });
  const chartSleep = days.map((ds) => { const l = logDay(ds); return l && l.sleep_hours != null ? Number(l.sleep_hours) : null; });
  const barColors = days.map((ds) => { const l = logDay(ds); const r = l && l.readiness != null ? Number(l.readiness) : null; return r == null ? "#5c7a92" : r >= 4 ? "#3fcf96" : r >= 3 ? "#e0a23c" : "#ef5a4d"; });

  const selected = goalies.find((g) => g.id === gid);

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
          <b>Carico</b> = sRPE (Borg 0–10 × minuti). <b>Readiness</b> e benessere su scala 1–5. I dati arrivano dal
          diario dell&apos;atleta.
        </p>
      </div>

      {loading && <p className="muted">Caricamento…</p>}

      {!loading && !gid && (
        <div className="card muted">Scegli un portiere per vedere carico e benessere.</div>
      )}

      {!loading && gid && (
        <>
          <div className="card">
            <h3 style={{ margin: "0 0 10px" }}>{selected?.full_name || selected?.last_name}</h3>
            <div className="kpis">
              <div className="kpi"><div className="k">Carico {period === "week" ? "settimana" : "mese"}</div><div className="v">{Math.round(periodLoad)}</div><div className="s">sRPE</div></div>
              <div className="kpi"><div className="k">Carico acuto 7g</div><div className="v">{Math.round(acute)}</div><div className="s">ultimi 7 giorni</div></div>
              <div className="kpi"><div className="k">ACWR 7:28</div><div className="v" style={{ color: acwrColor }}>{acwr == null ? "—" : acwr.toFixed(2)}</div><div className="s" style={{ color: acwrColor }}>{acwrLabel}</div></div>
              <div className="kpi"><div className="k">Readiness media</div><div className="v">{rdy == null ? "—" : rdy.toFixed(1)}</div><div className="s">1–5</div></div>
              <div className="kpi"><div className="k">Sonno medio</div><div className="v">{slp == null ? "—" : slp.toFixed(1) + "h"}</div><div className="s">nel periodo</div></div>
            </div>
            <div style={{ marginTop: 12, height: 240 }}>
              <RCChart
                type="bar"
                data={{
                  labels: chartLabels,
                  datasets: [
                    { type: "bar" as const, label: "Carico (sRPE)", data: chartLoad, backgroundColor: barColors, borderRadius: 3, yAxisID: "y", order: 2 },
                    { type: "line" as const, label: "Readiness (1–5)", data: chartReadiness, borderColor: "#c9a564", backgroundColor: "transparent", tension: 0.3, pointRadius: 3, spanGaps: true, yAxisID: "y1", order: 1 },
                    { type: "line" as const, label: "Sonno (h)", data: chartSleep, borderColor: "#4ac6e6", backgroundColor: "transparent", borderWidth: 2.5, tension: 0.3, pointRadius: 3, pointBackgroundColor: "#4ac6e6", spanGaps: true, yAxisID: "y1", order: 0 },
                  ],
                }}
                options={{
                  responsive: true, maintainAspectRatio: false,
                  plugins: { legend: { labels: { color: "#93a6c0", font: { size: 11 } } } },
                  scales: {
                    x: { ticks: { color: "#93a6c0", maxRotation: 60, minRotation: 0, font: { size: 9 } }, grid: { color: "#1c2b42" } },
                    y: { position: "left", title: { display: true, text: "Carico sRPE", color: "#93a6c0" }, ticks: { color: "#93a6c0" }, grid: { color: "#1c2b42" }, beginAtZero: true },
                    y1: { position: "right", min: 0, max: 10, title: { display: true, text: "Readiness / Sonno", color: "#93a6c0" }, ticks: { color: "#93a6c0" }, grid: { drawOnChartArea: false } },
                  },
                }}
              />
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>Colore barra = readiness del giorno (verde alta · oro media · rossa bassa).</div>
          </div>

          <div className="card">
            <h3 style={{ margin: "0 0 10px" }}>Dettaglio giornaliero</h3>
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead>
                  <tr><th>Giorno</th><th>Carico</th><th>Sonno</th><th>Qual.</th><th>E.matt</th><th>E.sera</th><th>Ready</th><th>Note atleta</th><th>Nota coach →</th></tr>
                </thead>
                <tbody>
                  {days.map((ds) => {
                    const d = parseYMD(ds);
                    const l = logDay(ds);
                    const L = srpeDay(ds);
                    const ab = absDay(ds);
                    return (
                      <tr key={ds}>
                        <td>{DOW[d.getDay()].slice(0, 3)} {d.getDate()}/{d.getMonth() + 1}</td>
                        <td>{L || "—"}</td>
                        <td>{l && l.sleep_hours != null ? l.sleep_hours + "h" : "—"}</td>
                        <td>{(l && l.sleep_quality) || "—"}</td>
                        <td>{(l && l.energy_morning) || "—"}</td>
                        <td>{(l && l.energy_evening) || "—"}</td>
                        <td>{(l && l.readiness) || "—"}</td>
                        <td className="muted">{ab ? "assente: " + ab.reason : l && l.notes ? l.notes : ""}</td>
                        <td>
                          {l ? (
                            <input
                              defaultValue={l.coach_comment || ""}
                              placeholder="rispondi all'atleta…"
                              onBlur={(e) => saveComment(l, e.target.value)}
                              style={{ minWidth: 160, fontSize: 12 }}
                            />
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h3 style={{ margin: "0 0 4px" }}>Valutazioni allenamento</h3>
            <p className="muted" style={{ fontSize: 12, margin: "0 0 10px" }}>Valutazioni delle sessioni (anche quelle inserite dagli assistenti). Scala 1–5.</p>
            {ratings.length === 0 ? (
              <span className="muted" style={{ fontSize: 13 }}>Nessuna valutazione per questo portiere.</span>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ textAlign: "left", color: "var(--mut)", fontSize: 11, textTransform: "uppercase" }}>
                      <th style={{ padding: "4px" }}>Data</th><th style={{ padding: "4px", textAlign: "center" }}>Impegno</th><th style={{ padding: "4px", textAlign: "center" }}>Intensità</th><th style={{ padding: "4px", textAlign: "center" }}>Tecnica</th><th style={{ padding: "4px" }}>Nota</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ratings.slice(0, 30).map((r, i) => (
                      <tr key={i} style={{ borderTop: "1px solid var(--line-soft)" }}>
                        <td style={{ padding: "5px 4px", whiteSpace: "nowrap" }}>{r.session_date}</td>
                        <td style={{ padding: "5px 4px", textAlign: "center" }}>{r.effort ?? "—"}</td>
                        <td style={{ padding: "5px 4px", textAlign: "center" }}>{r.intensity ?? "—"}</td>
                        <td style={{ padding: "5px 4px", textAlign: "center" }}>{r.technical ?? "—"}</td>
                        <td style={{ padding: "5px 4px", color: "var(--mut)" }}>{r.note || ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
