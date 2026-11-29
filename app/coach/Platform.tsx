"use client";

/* ============================================================
   Platform (coach) — profilo SP del portiere vs benchmark di
   categoria. Fonte: sp_sessions (skill 0–5). Primo incremento
   del modulo analytics; le analytics di tiro (GSAA/GxGC/shot
   map) verranno in un secondo momento.
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useState } from "react";
import { ymd, addDays } from "@/lib/dates";
import { RadarChart } from "@/app/athlete/charts";
import { sb } from "./sb";

type Row = any;

const SKILLS: [string, string][] = [
  ["skating", "Skating"],
  ["stickhandling", "Stick"],
  ["tracking", "Tracking"],
  ["footwork", "Footwork"],
  ["speed", "Speed"],
  ["box_control", "Box control"],
  ["rebound_control", "Rebound"],
  ["laterality", "Laterality"],
  ["performance", "Performance"],
];

function avg(rows: Row[], key: string): number | null {
  const vals = rows.map((r) => r[key]).filter((v) => v != null).map(Number);
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}
function seasonStart(): string {
  const d = new Date();
  const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1; // stagione ago–lug
  return y + "-08-01";
}

export function Platform({ allowedCats = null }: { allowedCats?: string[] | null }) {
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [gid, setGid] = useState("");
  const [period, setPeriod] = useState<"season" | "d90" | "all">("season");
  const [mine, setMine] = useState<Row[]>([]);   // sessioni del portiere
  const [benchRows, setBenchRows] = useState<Row[]>([]); // sessioni categoria (benchmark)
  const [loading, setLoading] = useState(false);

  const inScope = (g: Row) => !allowedCats || allowedCats.includes(g.category) || (g.extra_categories || []).some((c: string) => allowedCats!.includes(c));

  useEffect(() => {
    sb.from("goalies").select("id,full_name,last_name,category,extra_categories,is_own").is("merged_into", null).order("full_name")
      .then(({ data }: { data: Row[] | null }) => setGoalies((data || []).filter(inScope)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const goalie = goalies.find((g) => g.id === gid);

  const fromDate = useMemo(() => {
    if (period === "all") return "2000-01-01";
    if (period === "d90") return ymd(addDays(new Date(), -90));
    return seasonStart();
  }, [period]);

  const load = useCallback(async () => {
    if (!gid || !goalie) { setMine([]); setBenchRows([]); return; }
    setLoading(true);
    const [m, b] = await Promise.all([
      sb.from("sp_sessions").select("*").eq("goalie_id", gid).gte("session_date", fromDate).order("session_date", { ascending: false }),
      goalie.category
        ? sb.from("sp_sessions").select(SKILLS.map((s) => s[0]).join(",") + ",overall_rating,goalie_id").eq("category", goalie.category).gte("session_date", fromDate)
        : Promise.resolve({ data: [] as Row[] }),
    ]);
    setMine(m.data || []);
    setBenchRows((b as any).data || []);
    setLoading(false);
  }, [gid, goalie, fromDate]);

  useEffect(() => { load(); }, [load]);

  const myAvg = useMemo(() => Object.fromEntries(SKILLS.map(([k]) => [k, avg(mine, k)])), [mine]);
  const benchAvg = useMemo(() => Object.fromEntries(SKILLS.map(([k]) => [k, avg(benchRows, k)])), [benchRows]);
  const myOverall = avg(mine, "overall_rating");
  const benchOverall = avg(benchRows, "overall_rating");

  // punti di forza/debolezza vs benchmark
  const deltas = SKILLS.map(([k, label]) => ({ k, label, my: myAvg[k], d: myAvg[k] != null && benchAvg[k] != null ? (myAvg[k]! - benchAvg[k]!) : null }))
    .filter((x) => x.d != null)
    .sort((a, b) => (b.d! - a.d!));
  const strengths = deltas.slice(0, 3);
  const weaknesses = deltas.slice(-3).reverse();

  return (
    <section>
      <div className="card">
        <div className="toolbar">
          <label className="fld">Portiere
            <select value={gid} onChange={(e) => setGid(e.target.value)}>
              <option value="">— seleziona —</option>
              {goalies.map((g) => <option key={g.id} value={g.id}>{g.full_name || g.last_name}{g.category ? " · " + g.category : ""}</option>)}
            </select>
          </label>
          <label className="fld">Periodo
            <select value={period} onChange={(e) => setPeriod(e.target.value as any)}>
              <option value="season">Stagione in corso</option>
              <option value="d90">Ultimi 90 giorni</option>
              <option value="all">Tutto lo storico</option>
            </select>
          </label>
        </div>
      </div>

      {!gid ? (
        <div className="card muted">Seleziona un portiere per vedere il profilo SP.</div>
      ) : loading ? (
        <div className="card muted">Caricamento…</div>
      ) : mine.length === 0 ? (
        <div className="card muted">Nessuna sessione SP per questo portiere nel periodo scelto.</div>
      ) : (
        <>
          <div className="card" style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            <Kpi label="Sessioni" value={String(mine.length)} />
            <Kpi label="Overall (media)" value={myOverall != null ? myOverall.toFixed(2) : "—"} sub={benchOverall != null ? `cat. ${benchOverall.toFixed(2)}` : undefined} />
            <Kpi label="vs categoria" value={myOverall != null && benchOverall != null ? (myOverall - benchOverall >= 0 ? "+" : "") + (myOverall - benchOverall).toFixed(2) : "—"} good={myOverall != null && benchOverall != null ? myOverall >= benchOverall : undefined} />
          </div>

          <div className="card">
            <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Profilo SP vs benchmark {goalie?.category ? `(${goalie.category})` : ""}</h3>
            <RadarChart
              labels={SKILLS.map((s) => s[1])}
              datasets={[
                { label: goalie?.full_name || "Portiere", data: SKILLS.map(([k]) => myAvg[k] ?? 0), backgroundColor: "rgba(201,165,100,.25)", borderColor: "#c9a564", pointBackgroundColor: "#c9a564" },
                { label: "Benchmark cat.", data: SKILLS.map(([k]) => benchAvg[k] ?? 0), backgroundColor: "rgba(120,160,210,.12)", borderColor: "#6f93c0", pointBackgroundColor: "#6f93c0" },
              ]}
            />
          </div>

          <div className="card" style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <h4 style={{ margin: "0 0 6px", color: "var(--ok)" }}>Punti di forza</h4>
              {strengths.map((s) => (
                <div key={s.k} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "2px 0" }}>
                  <span>{s.label}</span><span className="muted">{s.my?.toFixed(2)} ({s.d! >= 0 ? "+" : ""}{s.d!.toFixed(2)})</span>
                </div>
              ))}
            </div>
            <div style={{ flex: 1, minWidth: 180 }}>
              <h4 style={{ margin: "0 0 6px", color: "#e0a23c" }}>Da migliorare</h4>
              {weaknesses.map((s) => (
                <div key={s.k} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "2px 0" }}>
                  <span>{s.label}</span><span className="muted">{s.my?.toFixed(2)} ({s.d! >= 0 ? "+" : ""}{s.d!.toFixed(2)})</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Sessioni recenti</h3>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "var(--mut)", fontSize: 11, textTransform: "uppercase" }}>
                  <th style={{ padding: "4px" }}>Data</th><th style={{ padding: "4px" }}>Avversario</th><th style={{ padding: "4px", textAlign: "center" }}>Overall</th><th style={{ padding: "4px" }}>Nota</th>
                </tr>
              </thead>
              <tbody>
                {mine.slice(0, 20).map((r) => (
                  <tr key={r.id} style={{ borderTop: "1px solid var(--line-soft)" }}>
                    <td style={{ padding: "5px 4px", whiteSpace: "nowrap" }}>{r.session_date}</td>
                    <td style={{ padding: "5px 4px" }}>{r.opponent || "—"}</td>
                    <td style={{ padding: "5px 4px", textAlign: "center", fontWeight: 700 }}>{r.overall_rating ?? "—"}</td>
                    <td style={{ padding: "5px 4px", color: "var(--mut)" }}>{r.note || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function Kpi({ label, value, sub, good }: { label: string; value: string; sub?: string; good?: boolean }) {
  return (
    <div style={{ minWidth: 120 }}>
      <div className="muted" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".4px" }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, color: good === undefined ? "var(--ink)" : good ? "var(--ok)" : "#e0a23c" }}>{value}</div>
      {sub && <div className="muted" style={{ fontSize: 11 }}>{sub}</div>}
    </div>
  );
}
