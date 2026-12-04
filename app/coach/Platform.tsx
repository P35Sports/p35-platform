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
import { RadarChart, LineChart } from "@/app/athlete/charts";
import { Scatter, Line } from "react-chartjs-2";
import { sb } from "./sb";
import { ShotDynamics } from "./ShotDynamics";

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

function pc(v: number | null): string { return v == null ? "—" : (v * 100).toFixed(1) + "%"; }
function gxgcTag(v: number | null): [string, string] | null {
  if (v == null || isNaN(v)) return null;
  return v < 3 ? ["Not enough", "#e0675a"] : v < 4.5 ? ["Below avg", "#e0a23c"] : v < 6.5 ? ["Good", "var(--ok)"] : ["Very good", "#c9a564"];
}

export function Platform({ allowedCats = null }: { allowedCats?: string[] | null }) {
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [gid, setGid] = useState("");
  const [mode, setMode] = useState<"sp" | "onice" | "report" | "shotmap" | "rankings" | "spanalysis" | "h2h" | "valmatch" | "catdyn">("sp");
  const [period, setPeriod] = useState<"season" | "d90" | "all">("season");
  const [mine, setMine] = useState<Row[]>([]);   // sessioni SP del portiere
  const [benchRows, setBenchRows] = useState<Row[]>([]); // sessioni SP categoria (benchmark)
  const [lab, setLab] = useState<Row[]>([]);     // partite on-ice del portiere
  const [labBench, setLabBench] = useState<Row[]>([]); // partite categoria (benchmark)
  const [shots, setShots] = useState<Row[]>([]); // tiri (shot map)
  const [games, setGames] = useState<Row[]>([]); // elenco partite (selettore)
  const [gameSel, setGameSel] = useState("");    // game_date scelta ('' = aggregato)
  const [loading, setLoading] = useState(false);

  const inScope = (g: Row) => !allowedCats || allowedCats.includes(g.category) || (g.extra_categories || []).some((c: string) => allowedCats!.includes(c));

  useEffect(() => {
    sb.from("goalies").select("id,full_name,last_name,category,extra_categories,is_own,year_of_birth,height_cm,catches,consent_parent,consent_date").is("merged_into", null).order("full_name")
      .then(({ data }: { data: Row[] | null }) => setGoalies((data || []).filter(inScope)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const goalie = goalies.find((g) => g.id === gid);

  const fromDate = useMemo(() => {
    if (period === "all") return "2000-01-01";
    if (period === "d90") return ymd(addDays(new Date(), -90));
    return seasonStart();
  }, [period]);

  const load = useCallback(async () => {
    if (!gid || !goalie) { setMine([]); setBenchRows([]); setLab([]); setLabBench([]); return; }
    setLoading(true);
    const wantSp = mode === "sp" || mode === "report" || mode === "spanalysis";
    const wantLab = mode === "onice" || mode === "report";
    if (wantSp) {
      const [m, b] = await Promise.all([
        sb.from("sp_sessions").select("*").eq("goalie_id", gid).not("opponent", "is", null).gte("session_date", fromDate).order("session_date", { ascending: false }),
        goalie.category
          ? sb.from("sp_sessions").select(SKILLS.map((s) => s[0]).join(",") + ",overall_rating,goalie_id").eq("category", goalie.category).not("opponent", "is", null).gte("session_date", fromDate)
          : Promise.resolve({ data: [] as Row[] }),
      ]);
      setMine(m.data || []);
      setBenchRows((b as any).data || []);
    } else { setMine([]); setBenchRows([]); }
    if (wantLab) {
      const [m, b] = await Promise.all([
        sb.from("goalie_lab_metrics").select("*").eq("goalie_id", gid).gte("game_date", fromDate).order("game_date", { ascending: false }),
        goalie.category
          ? sb.from("goalie_lab_metrics").select("sv_n,sv_coe,gsaa,gfullev,goals_against,category,goalie_id").eq("category", goalie.category).gte("game_date", fromDate)
          : Promise.resolve({ data: [] as Row[] }),
      ]);
      setLab(m.data || []);
      setLabBench((b as any).data || []);
    } else { setLab([]); setLabBench([]); }
    if (mode === "shotmap") {
      const { data } = await sb.from("shots").select("ice_x,ice_y,net_zone,is_goal,result,shot_type,situation,gc_type,game_date").eq("goalie_id", gid).gte("game_date", fromDate);
      setShots(data || []);
    } else { setShots([]); }
    setLoading(false);
  }, [gid, goalie, fromDate, mode]);

  useEffect(() => { load(); }, [load]);

  // elenco partite per il selettore (on-ice / shot map)
  useEffect(() => {
    setGameSel("");
    if (!gid) { setGames([]); return; }
    sb.from("goalie_lab_metrics").select("game_date,opponent").eq("goalie_id", gid).gte("game_date", fromDate).order("game_date", { ascending: false })
      .then(({ data }: { data: Row[] | null }) => {
        const seen = new Set<string>();
        setGames((data || []).filter((r) => { if (seen.has(r.game_date)) return false; seen.add(r.game_date); return true; }));
      });
  }, [gid, fromDate]);

  // filtro partita singola
  const labView = gameSel ? lab.filter((r) => r.game_date === gameSel) : lab;
  const shotsView = gameSel ? shots.filter((s) => s.game_date === gameSel) : shots;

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

  // aggregati on-ice (rispettano il filtro partita singola)
  const oice = useMemo(() => {
    const L = gameSel ? lab.filter((r) => r.game_date === gameSel) : lab;
    const n = L.length;
    const sumK = (k: string) => L.reduce((a, r) => a + (r[k] != null ? Number(r[k]) : 0), 0);
    return {
      n,
      svg: avg(L, "sv_n"),
      gsaaTot: L.length ? sumK("gsaa") : null,
      gxgc: avg(L, "gxgc"),
      ga: avg(L, "goals_against"),
      slot: avg(L, "slot_shots"),
      reb: n ? L.reduce((a, r) => a + (Number(r.gc_rebounds) || 0) + (Number(r.easy_rebounds) || 0), 0) / n : null,
      gcTot: n ? L.reduce((a, r) => a + (Number(r.gc_a) || 0) + (Number(r.gc_b) || 0) + (Number(r.gc_c) || 0), 0) / n : null,
    };
  }, [lab, gameSel]);
  const oiceBench = useMemo(() => ({
    svg: avg(labBench, "sv_n"), gsaa: avg(labBench, "gsaa"), ga: avg(labBench, "goals_against"),
  }), [labBench]);
  const oTag = gxgcTag(oice.gxgc);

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
          {(mode === "onice" || mode === "shotmap") && games.length > 0 && (
            <label className="fld">Vista
              <select value={gameSel} onChange={(e) => setGameSel(e.target.value)}>
                <option value="">Aggregato ({games.length} partite)</option>
                {games.map((g) => <option key={g.game_date} value={g.game_date}>{g.game_date} · {g.opponent || "?"}</option>)}
              </select>
            </label>
          )}
          <div style={{ flex: 1 }} />
          <div className="scope-seg" style={{ display: "inline-flex", gap: 4 }}>
            <button className={"btn sm" + (mode === "sp" ? "" : " ghost")} onClick={() => setMode("sp")}>SP (skill)</button>
            <button className={"btn sm" + (mode === "spanalysis" ? "" : " ghost")} onClick={() => setMode("spanalysis")}>SP Analysis</button>
            <button className={"btn sm" + (mode === "valmatch" ? "" : " ghost")} onClick={() => setMode("valmatch")}>Val. partita</button>
            <button className={"btn sm" + (mode === "onice" ? "" : " ghost")} onClick={() => setMode("onice")}>On-ice (partite)</button>
            <button className={"btn sm" + (mode === "shotmap" ? "" : " ghost")} onClick={() => setMode("shotmap")}>Shot map</button>
            <button className={"btn sm" + (mode === "rankings" ? "" : " ghost")} onClick={() => setMode("rankings")}>Rankings</button>
            <button className={"btn sm" + (mode === "h2h" ? "" : " ghost")} onClick={() => setMode("h2h")}>H2H</button>
            <button className={"btn sm" + (mode === "catdyn" ? "" : " ghost")} onClick={() => setMode("catdyn")}>Shot dynamics</button>
            <button className={"btn sm" + (mode === "report" ? "" : " ghost")} onClick={() => setMode("report")}>Report scout</button>
          </div>
        </div>
      </div>

      {mode === "rankings" ? (
        <Rankings goalies={goalies} fromDate={fromDate} highlightGid={gid} />
      ) : mode === "h2h" ? (
        <H2H goalies={goalies} fromDate={fromDate} defaultA={gid} />
      ) : mode === "catdyn" ? (
        <ShotDynamics allowedCats={allowedCats} />
      ) : !gid ? (
        <div className="card muted">Seleziona un portiere per vedere il profilo SP.</div>
      ) : loading ? (
        <div className="card muted">Caricamento…</div>
      ) : mode === "valmatch" ? (
        <ValMatch gid={gid} fromDate={fromDate} goalieName={goalie?.full_name || goalie?.last_name || ""} />
      ) : mode === "spanalysis" ? (
        mine.length === 0 ? <div className="card muted">Nessuna partita valutata per questo portiere nel periodo scelto.</div> : <SpAnalysis mine={mine} />
      ) : mode === "shotmap" ? (
        <ShotMap shots={shotsView} />
      ) : mode === "report" ? (
        <ScoutReport goalie={goalie} period={period}
          oice={oice} oiceBench={oiceBench} oTag={oTag} myAvg={myAvg} benchAvg={benchAvg} myOverall={myOverall} benchOverall={benchOverall}
          strengths={strengths} weaknesses={weaknesses} hasLab={lab.length > 0} hasSp={mine.length > 0} />
      ) : mode === "onice" ? (
        lab.length === 0 ? (
          <div className="card muted">Nessuna partita analizzata (lab) per questo portiere nel periodo scelto.</div>
        ) : (
          <>
            <div className="card" style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
              <Kpi label="Partite" value={String(oice.n)} />
              <Kpi label="SVG% (media)" value={pc(oice.svg)} sub={oiceBench.svg != null ? "cat. " + pc(oiceBench.svg) : undefined} good={oice.svg != null && oiceBench.svg != null ? oice.svg >= oiceBench.svg : undefined} />
              <Kpi label="GSAA totale" value={oice.gsaaTot != null ? oice.gsaaTot.toFixed(2) : "—"} good={oice.gsaaTot != null ? oice.gsaaTot >= 0 : undefined} sub="vs media lega (0)" />
              <Kpi label="GxGC (media)" value={oice.gxgc != null ? oice.gxgc.toFixed(2) : "—"} sub={oTag ? oTag[0] : undefined} />
              <Kpi label="GA / gara" value={oice.ga != null ? oice.ga.toFixed(2) : "—"} sub={oiceBench.ga != null ? "cat. " + oiceBench.ga.toFixed(2) : undefined} good={oice.ga != null && oiceBench.ga != null ? oice.ga <= oiceBench.ga : undefined} />
              <Kpi label="Slot / gara" value={oice.slot != null ? oice.slot.toFixed(1) : "—"} />
              <Kpi label="Rebound / gara" value={oice.reb != null ? oice.reb.toFixed(1) : "—"} />
            </div>

            {!gameSel && <OnIceTrend lab={labView} />}

            <div className="card">
              <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Partite</h3>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ textAlign: "left", color: "var(--mut)", fontSize: 11, textTransform: "uppercase" }}>
                      <th style={{ padding: "4px" }}>Data</th><th style={{ padding: "4px" }}>Avversario</th>
                      <th style={{ padding: "4px", textAlign: "center" }}>Tiri</th><th style={{ padding: "4px", textAlign: "center" }}>GA</th>
                      <th style={{ padding: "4px", textAlign: "center" }}>SVG%</th><th style={{ padding: "4px", textAlign: "center" }}>GSAA</th>
                      <th style={{ padding: "4px", textAlign: "center" }}>GxGC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {labView.slice(0, 30).map((r) => {
                      const tag = gxgcTag(r.gxgc != null ? Number(r.gxgc) : null);
                      const gs = r.gsaa != null ? Number(r.gsaa) : null;
                      return (
                        <tr key={r.boxscore_id} style={{ borderTop: "1px solid var(--line-soft)" }}>
                          <td style={{ padding: "5px 4px", whiteSpace: "nowrap" }}>{r.game_date}</td>
                          <td style={{ padding: "5px 4px" }}>{r.opponent || "—"}</td>
                          <td style={{ padding: "5px 4px", textAlign: "center" }}>{r.sog ?? "—"}</td>
                          <td style={{ padding: "5px 4px", textAlign: "center" }}>{r.goals_against ?? "—"}</td>
                          <td style={{ padding: "5px 4px", textAlign: "center" }}>{r.sv_n != null ? pc(Number(r.sv_n)) : "—"}</td>
                          <td style={{ padding: "5px 4px", textAlign: "center", color: gs == null ? "var(--mut)" : gs >= 0 ? "var(--ok)" : "#e0675a", fontWeight: 700 }}>{gs != null ? gs.toFixed(2) : "—"}</td>
                          <td style={{ padding: "5px 4px", textAlign: "center", color: tag ? tag[1] : "var(--mut)" }}>{r.gxgc != null ? Number(r.gxgc).toFixed(2) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            {!gameSel && <OnIceScatter lab={labView} />}
          </>
        )
      ) : mine.length === 0 ? (
        <div className="card muted">Nessuna partita valutata per questo portiere nel periodo scelto.</div>
      ) : (
        <>
          <div className="card" style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-start" }}>
            <Kpi label="Partite" value={String(mine.length)} />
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

          <h3 style={{ margin: "4px 2px 0", fontSize: 15 }}>Partita per partita</h3>
          {mine.slice(0, 25).map((r) => (
            <MatchSPCard key={r.id} r={r} benchAvg={benchAvg} />
          ))}
        </>
      )}
    </section>
  );
}

// Scheda SP di una singola partita: barre skill vs benchmark + nota (stile planner).
function MatchSPCard({ r, benchAvg }: { r: Row; benchAvg: Record<string, number | null> }) {
  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
        <h4 style={{ margin: 0 }}>{r.session_date} · {r.opponent || "?"}</h4>
        {r.overall_rating != null && <span style={{ fontSize: 13 }}>Overall <b style={{ color: "var(--gold)" }}>{Number(r.overall_rating).toFixed(1)}</b> / 5</span>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: "2px 18px", marginTop: 8 }}>
        {SKILLS.map(([k, name]) => {
          const v = r[k] != null ? Number(r[k]) : null;
          const b = benchAvg[k];
          return (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, padding: "2px 0" }}>
              <span style={{ width: 80, color: "var(--mut)" }}>{name}</span>
              <div style={{ position: "relative", flex: 1, height: 7, background: "var(--panel2)", borderRadius: 4 }}>
                <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${v != null ? (v / 5) * 100 : 0}%`, background: "var(--gold)", borderRadius: 4 }} />
                {b != null && <div style={{ position: "absolute", left: `${(b / 5) * 100}%`, top: -2, bottom: -2, width: 2, background: "#6f93c0" }} title="benchmark" />}
              </div>
              <span style={{ width: 26, textAlign: "right", fontWeight: 700 }}>{v != null ? v.toFixed(1) : "—"}</span>
            </div>
          );
        })}
      </div>
      {r.note && String(r.note).trim() && (
        <div style={{ marginTop: 8, fontSize: 13, borderTop: "1px solid var(--line-soft)", paddingTop: 6 }}>
          <span className="muted" style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: ".06em" }}>📝 Nota</span>
          <div style={{ marginTop: 2 }}>{r.note}</div>
        </div>
      )}
    </div>
  );
}

function ValMatch({ gid, fromDate, goalieName }: { gid: string; fromDate: string; goalieName: string }) {
  const [coachRows, setCoachRows] = useState<Row[]>([]);
  const [selfRows, setSelfRows] = useState<Row[]>([]);
  const [sel, setSel] = useState("");
  const [loading, setLoading] = useState(false);
  const key = (r: Row) => (r.session_date || r.game_date) + "|" + (r.opponent || "");

  useEffect(() => {
    if (!gid) { setCoachRows([]); setSelfRows([]); return; }
    setLoading(true);
    Promise.all([
      sb.from("sp_sessions").select("*").eq("goalie_id", gid).not("opponent", "is", null).gte("session_date", fromDate).order("session_date", { ascending: false }),
      sb.from("athlete_self_sp").select("*").eq("goalie_id", gid).gte("game_date", fromDate).order("game_date", { ascending: false }),
    ]).then(([c, s]) => { setCoachRows(c.data || []); setSelfRows(s.data || []); setLoading(false); });
  }, [gid, fromDate]);

  const matches = useMemo(() => {
    const m: Record<string, { date: string; opp: string; coach?: Row; self?: Row }> = {};
    coachRows.forEach((r) => { const k = key(r); (m[k] ||= { date: r.session_date, opp: r.opponent || "" }).coach = r; });
    selfRows.forEach((r) => { const k = key(r); (m[k] ||= { date: r.game_date, opp: r.opponent || "" }).self = r; });
    return Object.entries(m).map(([k, v]) => ({ k, ...v })).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [coachRows, selfRows]);

  useEffect(() => { if (!sel && matches.length) setSel(matches[0].k); }, [matches, sel]);
  const cur = matches.find((x) => x.k === sel);

  if (loading) return <div className="card muted">Caricamento…</div>;
  if (!matches.length) return <div className="card muted">Nessuna valutazione di partita (né tua né dell&apos;atleta) nel periodo scelto.</div>;

  return (
    <>
      <div className="card">
        <label className="fld">Partita
          <select value={sel} onChange={(e) => setSel(e.target.value)}>
            {matches.map((m) => <option key={m.k} value={m.k}>{m.date} · {m.opp || "?"}{m.coach && m.self ? " ✓✓" : m.coach ? " · solo tua" : " · solo atleta"}</option>)}
          </select>
        </label>
      </div>
      {cur && (
        <div className="card">
          <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>{cur.date} · {cur.opp || "?"} — Allenatore vs Autovalutazione</h3>
          <RadarChart
            labels={SKILLS.map((s) => s[1])}
            datasets={[
              { label: "Allenatore (tu)", data: SKILLS.map(([k]) => cur.coach && cur.coach[k] != null ? Number(cur.coach[k]) : 0), backgroundColor: "rgba(201,165,100,.25)", borderColor: "#c9a564", pointBackgroundColor: "#c9a564" },
              { label: "Atleta (auto)", data: SKILLS.map(([k]) => cur.self && cur.self[k] != null ? Number(cur.self[k]) : 0), backgroundColor: "rgba(120,160,210,.16)", borderColor: "#6f93c0", pointBackgroundColor: "#6f93c0" },
            ]}
          />
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, marginTop: 12 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--mut)", fontSize: 11, textTransform: "uppercase" }}>
                <th style={{ padding: "4px" }}>Skill</th><th style={{ padding: "4px", textAlign: "center", color: "#c9a564" }}>Tu</th><th style={{ padding: "4px", textAlign: "center", color: "#6f93c0" }}>Atleta</th><th style={{ padding: "4px", textAlign: "center" }}>Δ</th>
              </tr>
            </thead>
            <tbody>
              {SKILLS.map(([k, l]) => {
                const c = cur.coach && cur.coach[k] != null ? Number(cur.coach[k]) : null;
                const s = cur.self && cur.self[k] != null ? Number(cur.self[k]) : null;
                const d = c != null && s != null ? s - c : null;
                return (
                  <tr key={k} style={{ borderTop: "1px solid var(--line-soft)" }}>
                    <td style={{ padding: "5px 4px", fontWeight: 600 }}>{l}</td>
                    <td style={{ padding: "5px 4px", textAlign: "center" }}>{c != null ? c.toFixed(1) : "—"}</td>
                    <td style={{ padding: "5px 4px", textAlign: "center" }}>{s != null ? s.toFixed(1) : "—"}</td>
                    <td style={{ padding: "5px 4px", textAlign: "center", fontWeight: 700, color: d == null ? "var(--mut)" : Math.abs(d) >= 1 ? "#e0a23c" : "var(--mut)" }}>{d == null ? "—" : (d > 0 ? "+" : "") + d.toFixed(1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {(cur.coach?.note || cur.self?.note) && (
            <div style={{ marginTop: 10, fontSize: 13 }}>
              {cur.coach?.note && <div><b style={{ color: "#c9a564" }}>Tua nota:</b> {cur.coach.note}</div>}
              {cur.self?.note && <div style={{ marginTop: 4 }}><b style={{ color: "#6f93c0" }}>Nota atleta:</b> {cur.self.note}</div>}
            </div>
          )}
          <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>Δ = autovalutazione − tua valutazione. |Δ| ≥ 1 evidenziato: dove atleta e allenatore vedono le cose diversamente.</div>
        </div>
      )}
    </>
  );
}

function SpAnalysis({ mine }: { mine: Row[] }) {
  const [skill, setSkill] = useState("skating");
  const asc = useMemo(() => [...mine].sort((a, b) => (a.session_date || "").localeCompare(b.session_date || "")), [mine]);
  const labels = asc.map((r) => r.session_date);
  const toData = (k: string) => asc.map((r) => (r[k] != null ? Number(r[k]) : null));

  // progressi: media primo terzo vs ultimo terzo
  const third = Math.max(1, Math.floor(asc.length / 3));
  const early = asc.slice(0, third);
  const recent = asc.slice(-third);
  const skillLabel = (k: string) => SKILLS.find((s) => s[0] === k)?.[1] || k;

  return (
    <>
      <div className="card">
        <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Andamento nel tempo</h3>
        <LineChart
          labels={labels}
          datasets={[
            { label: "Overall", data: toData("overall_rating"), borderColor: "#c9a564", backgroundColor: "rgba(201,165,100,.15)", tension: 0.3, spanGaps: true },
            { label: skillLabel(skill), data: toData(skill), borderColor: "#6f93c0", backgroundColor: "rgba(120,160,210,.12)", tension: 0.3, spanGaps: true },
          ]}
          yMin={0}
          yMax={5}
          yStep={1}
          height={240}
        />
        <div style={{ marginTop: 8 }}>
          <label className="fld" style={{ display: "inline-block" }}>Skill sovrapposta
            <select value={skill} onChange={(e) => setSkill(e.target.value)}>
              {SKILLS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
        </div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Profilo: inizio vs recente</h3>
        <RadarChart
          labels={SKILLS.map((s) => s[1])}
          datasets={[
            { label: "Inizio periodo", data: SKILLS.map(([k]) => avg(early, k) ?? 0), backgroundColor: "rgba(120,160,210,.14)", borderColor: "#6f93c0", pointBackgroundColor: "#6f93c0" },
            { label: "Recente", data: SKILLS.map(([k]) => avg(recent, k) ?? 0), backgroundColor: "rgba(201,165,100,.25)", borderColor: "#c9a564", pointBackgroundColor: "#c9a564" },
          ]}
        />
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 4px", fontSize: 15 }}>Progressi</h3>
        <p className="muted" style={{ fontSize: 12, margin: "0 0 10px" }}>
          Media del primo terzo del periodo vs l&apos;ultimo terzo ({early.length} vs {recent.length} sessioni).
        </p>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "var(--mut)", fontSize: 11, textTransform: "uppercase" }}>
              <th style={{ padding: "4px" }}>Skill</th><th style={{ padding: "4px", textAlign: "center" }}>Inizio</th>
              <th style={{ padding: "4px", textAlign: "center" }}>Recente</th><th style={{ padding: "4px", textAlign: "center" }}>Δ</th>
            </tr>
          </thead>
          <tbody>
            {[["overall_rating", "Overall"], ...SKILLS].map(([k, l]) => {
              const a = avg(early, k), b = avg(recent, k);
              const d = a != null && b != null ? b - a : null;
              return (
                <tr key={k} style={{ borderTop: "1px solid var(--line-soft)" }}>
                  <td style={{ padding: "5px 4px", fontWeight: k === "overall_rating" ? 800 : 600 }}>{l}</td>
                  <td style={{ padding: "5px 4px", textAlign: "center" }}>{a != null ? a.toFixed(2) : "—"}</td>
                  <td style={{ padding: "5px 4px", textAlign: "center" }}>{b != null ? b.toFixed(2) : "—"}</td>
                  <td style={{ padding: "5px 4px", textAlign: "center", fontWeight: 700, color: d == null ? "var(--mut)" : d > 0.01 ? "var(--ok)" : d < -0.01 ? "#e0675a" : "var(--mut)" }}>
                    {d == null ? "—" : (d > 0 ? "▲ +" : d < 0 ? "▼ " : "= ") + d.toFixed(2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function OnIceTrend({ lab }: { lab: Row[] }) {
  const asc = [...lab].sort((a, b) => (a.game_date || "").localeCompare(b.game_date || ""));
  if (asc.length < 2) return null;
  const labels = asc.map((r) => r.game_date);
  const gsaa = asc.map((r) => (r.gsaa != null ? Number(r.gsaa) : null));
  const svg = asc.map((r) => (r.sv_n != null ? Number(r.sv_n) * 100 : null));
  const baseX = { ticks: { color: "#7a90b0", font: { size: 9 }, maxRotation: 60, minRotation: 60 }, grid: { display: false } };
  const baseY = { ticks: { color: "#7a90b0", font: { size: 9 } }, grid: { color: "rgba(255,255,255,.06)" } };
  return (
    <div className="card" style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 320px", minWidth: 280 }}>
        <h3 style={{ margin: "0 0 6px", fontSize: 14 }}>GSAA per partita</h3>
        <div style={{ height: 200 }}>
          <Line
            data={{ labels, datasets: [{ data: gsaa, borderColor: "#9fb0c8", borderWidth: 2, pointRadius: 2, tension: 0.25, spanGaps: true, fill: { target: { value: 0 }, above: "rgba(34,197,94,.28)", below: "rgba(239,68,68,.30)" } }] }}
            options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: baseX, y: baseY } }}
          />
        </div>
        <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>verde sopra 0 = sopra la media · rosso sotto 0 = sotto</div>
      </div>
      <div style={{ flex: "1 1 320px", minWidth: 280 }}>
        <h3 style={{ margin: "0 0 6px", fontSize: 14 }}>SVG% per partita</h3>
        <div style={{ height: 200 }}>
          <Line
            data={{ labels, datasets: [{ data: svg, borderColor: "#3b82f6", backgroundColor: "rgba(59,130,246,.12)", borderWidth: 2, pointRadius: 2, tension: 0.25, spanGaps: true, fill: true }] }}
            options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: baseX, y: { ...baseY, suggestedMin: 70, suggestedMax: 100 } } }}
          />
        </div>
      </div>
    </div>
  );
}

function OnIceScatter({ lab }: { lab: Row[] }) {
  const pts = lab.filter((r) => r.exp_gc != null && r.gxgc != null)
    .map((r) => ({ x: Number(r.exp_gc), y: Number(r.gxgc), op: r.opponent, d: r.game_date }));
  if (pts.length < 2) return null;
  const colors = pts.map((p) => { const t = gxgcTag(p.y); return t ? t[1] : "#888"; });
  return (
    <div className="card">
      <h3 style={{ margin: "0 0 4px", fontSize: 15 }}>ExpGC vs GxGC</h3>
      <p className="muted" style={{ fontSize: 12, margin: "0 0 10px" }}>Ogni punto è una partita: quantità di occasioni concesse (asse X) vs qualità delle parate sulle occasioni (asse Y, più alto = meglio).</p>
      <div style={{ height: 260 }}>
        <Scatter
          data={{ datasets: [{ label: "Partite", data: pts, pointBackgroundColor: colors, pointBorderColor: colors, pointRadius: 5 }] }}
          options={{
            responsive: true, maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: { callbacks: { label: (c: any) => { const p = pts[c.dataIndex]; return `${p.d} ${p.op || ""}: ExpGC ${p.x.toFixed(1)}, GxGC ${p.y.toFixed(1)}`; } } },
            },
            scales: {
              x: { title: { display: true, text: "Expected GC", color: "#93a6c0" }, ticks: { color: "#93a6c0" }, grid: { color: "#1c2b42" } },
              y: { title: { display: true, text: "GxGC", color: "#93a6c0" }, suggestedMin: 0, suggestedMax: 10, ticks: { color: "#93a6c0" }, grid: { color: "#1c2b42" } },
            },
          }}
        />
      </div>
    </div>
  );
}

function H2H({ goalies, fromDate, defaultA }: { goalies: Row[]; fromDate: string; defaultA: string }) {
  const [a, setA] = useState(defaultA || "");
  const [b, setB] = useState("");
  const [data, setData] = useState<{ a: any; b: any } | null>(null);
  const [loading, setLoading] = useState(false);
  const nameOf = (id: string) => { const g = goalies.find((x) => x.id === id); return g ? (g.full_name || g.last_name) : "—"; };

  useEffect(() => {
    if (!a || !b) { setData(null); return; }
    let on = true;
    setLoading(true);
    const loadOne = async (id: string) => {
      const [sp, lab] = await Promise.all([
        sb.from("sp_sessions").select(SKILLS.map((s) => s[0]).join(",") + ",overall_rating").eq("goalie_id", id).not("opponent", "is", null).gte("session_date", fromDate),
        sb.from("goalie_lab_metrics").select("sv_n,gsaa,gxgc,goals_against").eq("goalie_id", id).gte("game_date", fromDate),
      ]);
      const sprows = (sp.data || []) as Row[]; const labrows = (lab.data || []) as Row[];
      return {
        sp: Object.fromEntries(SKILLS.map(([k]) => [k, avg(sprows, k)])) as Record<string, number | null>,
        overall: avg(sprows, "overall_rating"), n: labrows.length,
        svg: avg(labrows, "sv_n"),
        gsaa: labrows.length ? labrows.reduce((x, r) => x + (r.gsaa != null ? Number(r.gsaa) : 0), 0) : null,
        gxgc: avg(labrows, "gxgc"), ga: avg(labrows, "goals_against"),
      };
    };
    Promise.all([loadOne(a), loadOne(b)]).then(([da, db]) => { if (on) { setData({ a: da, b: db }); setLoading(false); } });
    return () => { on = false; };
  }, [a, b, fromDate]);

  const rows: { label: string; a: number | null; b: number | null; fmt: (v: number | null) => string; higher: boolean }[] = data ? [
    { label: "Partite", a: data.a.n, b: data.b.n, fmt: (v) => v != null ? String(v) : "—", higher: true },
    { label: "SVG%", a: data.a.svg, b: data.b.svg, fmt: (v) => pc(v), higher: true },
    { label: "GSAA totale", a: data.a.gsaa, b: data.b.gsaa, fmt: (v) => v != null ? v.toFixed(2) : "—", higher: true },
    { label: "GxGC medio", a: data.a.gxgc, b: data.b.gxgc, fmt: (v) => v != null ? v.toFixed(2) : "—", higher: true },
    { label: "GA / gara", a: data.a.ga, b: data.b.ga, fmt: (v) => v != null ? v.toFixed(2) : "—", higher: false },
    { label: "Overall SP", a: data.a.overall, b: data.b.overall, fmt: (v) => v != null ? v.toFixed(2) : "—", higher: true },
  ] : [];

  return (
    <>
      <div className="card">
        <div className="toolbar">
          <label className="fld">Portiere A
            <select value={a} onChange={(e) => setA(e.target.value)}>
              <option value="">—</option>
              {goalies.map((g) => <option key={g.id} value={g.id}>{g.full_name || g.last_name}</option>)}
            </select>
          </label>
          <label className="fld">Portiere B
            <select value={b} onChange={(e) => setB(e.target.value)}>
              <option value="">—</option>
              {goalies.map((g) => <option key={g.id} value={g.id}>{g.full_name || g.last_name}</option>)}
            </select>
          </label>
        </div>
      </div>
      {!a || !b ? (
        <div className="card muted">Seleziona due portieri da confrontare.</div>
      ) : loading ? (
        <div className="card muted">Caricamento…</div>
      ) : !data ? null : (
        <>
          <div className="card">
            <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Confronto</h3>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "var(--mut)", fontSize: 11, textTransform: "uppercase" }}>
                  <th style={{ padding: "4px" }}>Metrica</th>
                  <th style={{ padding: "4px", textAlign: "right", color: "#c9a564" }}>{nameOf(a)}</th>
                  <th style={{ padding: "4px", textAlign: "right", color: "#6f93c0" }}>{nameOf(b)}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const cmp = (r.a != null && r.b != null && r.label !== "Partite") ? (r.higher ? Math.sign(r.a - r.b) : Math.sign(r.b - r.a)) : 0;
                  return (
                    <tr key={r.label} style={{ borderTop: "1px solid var(--line-soft)" }}>
                      <td style={{ padding: "5px 4px", fontWeight: 600 }}>{r.label}</td>
                      <td style={{ padding: "5px 4px", textAlign: "right", fontWeight: 700, color: cmp > 0 ? "var(--ok)" : "var(--ink)" }}>{r.fmt(r.a)}</td>
                      <td style={{ padding: "5px 4px", textAlign: "right", fontWeight: 700, color: cmp < 0 ? "var(--ok)" : "var(--ink)" }}>{r.fmt(r.b)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="card">
            <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Profilo tecnico</h3>
            <RadarChart
              labels={SKILLS.map((s) => s[1])}
              datasets={[
                { label: nameOf(a), data: SKILLS.map(([k]) => data.a.sp[k] ?? 0), backgroundColor: "rgba(201,165,100,.22)", borderColor: "#c9a564", pointBackgroundColor: "#c9a564" },
                { label: nameOf(b), data: SKILLS.map(([k]) => data.b.sp[k] ?? 0), backgroundColor: "rgba(120,160,210,.16)", borderColor: "#6f93c0", pointBackgroundColor: "#6f93c0" },
              ]}
            />
          </div>
        </>
      )}
    </>
  );
}

function Rankings({ goalies, fromDate, highlightGid }: { goalies: Row[]; fromDate: string; highlightGid: string }) {
  const cats = useMemo(() => [...new Set(goalies.map((g) => g.category).filter(Boolean))].sort(), [goalies]);
  const [cat, setCat] = useState("");
  const [metric, setMetric] = useState<"svg" | "gsaa" | "gxgc" | "ga">("svg");
  const [minG, setMinG] = useState(3);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => { if (!cat && cats.length) setCat(cats[0]); }, [cats, cat]);

  useEffect(() => {
    if (!cat) { setRows([]); return; }
    setLoading(true);
    sb.from("goalie_lab_metrics").select("goalie_id,sv_n,gsaa,gxgc,goals_against").eq("category", cat).gte("game_date", fromDate)
      .then(({ data }: { data: Row[] | null }) => { setRows(data || []); setLoading(false); });
  }, [cat, fromDate]);

  const nameOf = (id: string) => { const g = goalies.find((x) => x.id === id); return g ? (g.full_name || g.last_name) : "—"; };

  const METRICS: Record<string, { label: string; higher: boolean; fmt: (v: number | null) => string; calc: (rs: Row[]) => number | null }> = {
    svg: { label: "SVG%", higher: true, fmt: (v) => pc(v), calc: (rs) => avg(rs, "sv_n") },
    gsaa: { label: "GSAA totale", higher: true, fmt: (v) => v != null ? v.toFixed(2) : "—", calc: (rs) => rs.length ? rs.reduce((a, r) => a + (r.gsaa != null ? Number(r.gsaa) : 0), 0) : null },
    gxgc: { label: "GxGC medio", higher: true, fmt: (v) => v != null ? v.toFixed(2) : "—", calc: (rs) => avg(rs, "gxgc") },
    ga: { label: "GA / gara", higher: false, fmt: (v) => v != null ? v.toFixed(2) : "—", calc: (rs) => avg(rs, "goals_against") },
  };
  const M = METRICS[metric];

  const ranked = useMemo(() => {
    const by: Record<string, Row[]> = {};
    rows.forEach((r) => (by[r.goalie_id] ||= []).push(r));
    return Object.entries(by)
      .map(([id, rs]) => ({ id, n: rs.length, val: M.calc(rs) }))
      .filter((x) => x.n >= minG && x.val != null)
      .sort((a, b) => M.higher ? (b.val! - a.val!) : (a.val! - b.val!));
  }, [rows, metric, minG]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="card">
        <div className="toolbar">
          <label className="fld">Categoria
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              {cats.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="fld">Metrica
            <select value={metric} onChange={(e) => setMetric(e.target.value as any)}>
              <option value="svg">SVG%</option>
              <option value="gsaa">GSAA totale</option>
              <option value="gxgc">GxGC medio</option>
              <option value="ga">GA / gara</option>
            </select>
          </label>
          <label className="fld">Min. partite
            <input type="number" min={1} max={50} value={minG} onChange={(e) => setMinG(parseInt(e.target.value) || 1)} style={{ width: 60 }} />
          </label>
        </div>
      </div>
      <div className="card">
        {loading ? <div className="muted">Caricamento…</div> : ranked.length === 0 ? (
          <div className="muted">Nessun portiere con almeno {minG} partite in {cat} nel periodo.</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--mut)", fontSize: 11, textTransform: "uppercase" }}>
                <th style={{ padding: "4px", width: 36 }}>#</th><th style={{ padding: "4px" }}>Portiere</th>
                <th style={{ padding: "4px", textAlign: "center" }}>Partite</th><th style={{ padding: "4px", textAlign: "right" }}>{M.label}</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((r, i) => {
                const hl = r.id === highlightGid;
                return (
                  <tr key={r.id} style={{ borderTop: "1px solid var(--line-soft)", background: hl ? "rgba(201,165,100,.14)" : undefined }}>
                    <td style={{ padding: "5px 4px", fontWeight: 700, color: i < 3 ? "var(--gold)" : "var(--mut)" }}>{i + 1}</td>
                    <td style={{ padding: "5px 4px", fontWeight: hl ? 800 : 600 }}>{nameOf(r.id)}</td>
                    <td style={{ padding: "5px 4px", textAlign: "center" }}>{r.n}</td>
                    <td style={{ padding: "5px 4px", textAlign: "right", fontWeight: 700 }}>{M.fmt(r.val)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>Classifica per {M.label} · {M.higher ? "più alto = meglio" : "più basso = meglio"}. Il portiere selezionato è evidenziato.</div>
      </div>
    </>
  );
}

const NETGRID = [["Alto sx", "Alto centro", "Alto dx"], ["Med sx", "5-hole", "Med dx"], ["Basso sx", "Basso centro", "Basso dx"]];

function ShotMap({ shots }: { shots: Row[] }) {
  const [fType, setFType] = useState("");   // filtro shot_type
  const [fSit, setFSit] = useState("");     // filtro situazione
  const types = [...new Set(shots.map((s) => s.shot_type).filter(Boolean))].sort();
  const sits = [...new Set(shots.map((s) => s.situation).filter(Boolean))].sort();
  const base = shots.filter((s) => (!fType || s.shot_type === fType) && (!fSit || s.situation === fSit));
  const pts = base.filter((s) => s.ice_x != null && s.ice_y != null && +s.ice_x > 0 && +s.ice_y > 0);
  const saves = pts.filter((s) => !s.is_goal);
  const goals = pts.filter((s) => s.is_goal);
  // costanti rink (portate dal planner): viewBox 520x620
  const GY = 140, GX = 260, PPM = 16;
  const CREASE_R = 1.83 * PPM, FO_Y = GY + 6 * PPM, FO_R = 4.5 * PPM;
  const FO_LX = GX - 6.7 * PPM, FO_RX = GX + 6.7 * PPM;
  const BLUE_Y = GY + 17.28 * PPM, RED_Y = GY + 30 * PPM, GOAL_W = 1.83 * PPM;

  // griglia porta
  const zm: Record<string, { n: number; g: number }> = {};
  base.filter((s) => s.net_zone).forEach((s) => { (zm[s.net_zone] ||= { n: 0, g: 0 }); zm[s.net_zone].n++; if (s.is_goal) zm[s.net_zone].g++; });
  const haveNet = Object.keys(zm).length > 0;

  // SV% per tipo di azione (sull'intero set, non filtrato)
  const byType: Record<string, { n: number; g: number }> = {};
  shots.forEach((s) => { const k = s.shot_type || "—"; (byType[k] ||= { n: 0, g: 0 }); byType[k].n++; if (s.is_goal) byType[k].g++; });

  if (!shots.length) return <div className="card muted">Nessun tiro per questo portiere nel periodo scelto.</div>;

  return (
   <>
    <div className="card">
      <div className="toolbar">
        <label className="fld">Tipo tiro
          <select value={fType} onChange={(e) => setFType(e.target.value)}>
            <option value="">— tutti —</option>
            {types.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="fld">Situazione
          <select value={fSit} onChange={(e) => setFSit(e.target.value)}>
            <option value="">— tutte —</option>
            {sits.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
      </div>
    </div>
    <div className="card" style={{ display: "flex", gap: 24, flexWrap: "wrap", justifyContent: "center" }}>
      {/* RINK */}
      <div style={{ flex: "1 1 320px", maxWidth: 360 }}>
        <h3 style={{ margin: "0 0 8px", fontSize: 14, textTransform: "uppercase", letterSpacing: ".06em", color: "var(--mut)" }}>Posizione tiri (ghiaccio)</h3>
        {pts.length === 0 ? <div className="muted" style={{ fontSize: 13 }}>Nessuna coordinata ghiaccio.</div> : (
          <svg viewBox="0 0 520 620" style={{ width: "100%", maxWidth: 340, background: "#fff", border: "1.5px solid #c8445a", borderRadius: 38, display: "block", margin: "0 auto" }}>
            <line x1="0" y1={GY} x2="520" y2={GY} stroke="#c8445a" strokeWidth="2" />
            <path d={`M ${GX - CREASE_R} ${GY} A ${CREASE_R} ${CREASE_R} 0 0 1 ${GX + CREASE_R} ${GY}`} fill="#c8dcf0" fillOpacity=".6" stroke="#3a6db0" strokeWidth="1" />
            <polygon points={`${GX - GOAL_W / 2},${GY + 2} ${GX + GOAL_W / 2},${GY + 2} ${FO_RX},${FO_Y} ${FO_LX},${FO_Y}`} fill="#c8dcf0" fillOpacity=".4" stroke="#3a6db0" strokeWidth="1.2" strokeOpacity=".6" />
            <circle cx={FO_LX} cy={FO_Y} r={FO_R} fill="none" stroke="#c8445a" strokeWidth="1.8" />
            <circle cx={FO_LX} cy={FO_Y} r="3" fill="#c8445a" />
            <circle cx={FO_RX} cy={FO_Y} r={FO_R} fill="none" stroke="#c8445a" strokeWidth="1.8" />
            <circle cx={FO_RX} cy={FO_Y} r="3" fill="#c8445a" />
            <line x1="0" y1={BLUE_Y} x2="520" y2={BLUE_Y} stroke="#3a6db0" strokeWidth="7" strokeOpacity=".8" />
            <line x1="0" y1={RED_Y} x2="520" y2={RED_Y} stroke="#c8445a" strokeWidth="5" strokeDasharray="12,8" />
            <rect x={GX - GOAL_W / 2} y={GY - 8} width={GOAL_W} height="8" fill="none" stroke="#c8445a" strokeWidth="2.5" />
            {saves.map((s, i) => <circle key={"s" + i} cx={(+s.ice_x).toFixed(1)} cy={(+s.ice_y).toFixed(1)} r="5" fill="#3b82f6" fillOpacity=".7" stroke="#0f2540" strokeWidth=".5" />)}
            {goals.map((s, i) => <circle key={"g" + i} cx={(+s.ice_x).toFixed(1)} cy={(+s.ice_y).toFixed(1)} r="7" fill="#ef4444" fillOpacity=".9" stroke="#fff" strokeWidth="1.5" />)}
          </svg>
        )}
        <div style={{ fontSize: 12, color: "var(--mut)", marginTop: 6, textAlign: "center" }}>
          <span style={{ color: "#3b82f6" }}>● save</span> · <span style={{ color: "#ef4444" }}>● goal</span> · {pts.length} tiri ({goals.length} gol)
        </div>
      </div>

      {/* NET GRID */}
      <div style={{ flex: "1 1 240px", maxWidth: 300 }}>
        <h3 style={{ margin: "0 0 8px", fontSize: 14, textTransform: "uppercase", letterSpacing: ".06em", color: "var(--mut)" }}>Zona porta (gol / tiri)</h3>
        {!haveNet ? <div className="muted" style={{ fontSize: 13 }}>Nessuna zona porta registrata.</div> : (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
            {NETGRID.flat().map((lbl) => {
              const v = zm[lbl] || { n: 0, g: 0 };
              const ratio = v.n ? v.g / v.n : 0;
              const bg = v.n ? `rgba(239,68,68,${(0.1 + ratio * 0.6).toFixed(2)})` : "transparent";
              return (
                <div key={lbl} style={{ background: bg, border: "1px solid var(--line-soft)", borderRadius: 6, padding: "10px 4px", textAlign: "center", minHeight: 54 }}>
                  <div style={{ fontSize: 10, color: "var(--mut)" }}>{lbl}</div>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{v.n ? `${v.g}/${v.n}` : "—"}</div>
                </div>
              );
            })}
          </div>
        )}
        <div style={{ fontSize: 11, color: "var(--mut)", marginTop: 6 }}>gol/tiri per zona · più rosso = più gol subiti</div>
      </div>
    </div>
    {Object.keys(byType).length > 0 && (
      <div className="card">
        <h3 style={{ margin: "0 0 8px", fontSize: 14, textTransform: "uppercase", letterSpacing: ".06em", color: "var(--mut)" }}>Per tipo di azione</h3>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "var(--mut)", fontSize: 11, textTransform: "uppercase" }}>
              <th style={{ padding: "4px" }}>Tipo</th><th style={{ padding: "4px", textAlign: "center" }}>Tiri</th><th style={{ padding: "4px", textAlign: "center" }}>Gol</th><th style={{ padding: "4px", textAlign: "center" }}>SV%</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(byType).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => (
              <tr key={k} style={{ borderTop: "1px solid var(--line-soft)", cursor: "pointer", background: fType === k ? "rgba(201,165,100,.14)" : undefined }} onClick={() => setFType(fType === k ? "" : k)}>
                <td style={{ padding: "5px 4px", fontWeight: 600 }}>{k}</td>
                <td style={{ padding: "5px 4px", textAlign: "center" }}>{v.n}</td>
                <td style={{ padding: "5px 4px", textAlign: "center" }}>{v.g}</td>
                <td style={{ padding: "5px 4px", textAlign: "center", fontWeight: 700 }}>{v.n ? ((v.n - v.g) / v.n * 100).toFixed(0) + "%" : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>Tocca una riga per filtrare la mappa su quel tipo.</div>
      </div>
    )}
   </>
  );
}

const REPORT_I18N = {
  en: {
    title: "Goalie Scouting Report", consent: "⚠ Consent not on record for this athlete. Do not share externally without explicit authorization.",
    name: "Name", birthYear: "Birth year", age: "age", category: "Category", catches: "Catches", left: "Left", right: "Right", height: "Height", period: "Period",
    onice: "On-ice performance", games: "Games", gsaaTot: "GSAA (total)", gaGame: "GA / game",
    tech: "Technical profile (vs category)", cat: "Category", overall: "Overall rating", strengths: "Strengths", development: "Development",
    assessment: "Assessment", footer: "Generated by P35 Sports · Objective metrics only. GSAA = Goals Saved Above Average; GxGC = goal quality per chance; SVG% = save percentage.",
    seasons: { season: "Current season", d90: "Last 90 days", all: "All-time" },
    aSv: (v: string, dp: number | null, n: number) => `Save percentage of ${v}${dp != null ? ` (${dp >= 0 ? "+" : ""}${dp.toFixed(1)}pp vs category average)` : ""} over ${n} analysed games.`,
    aGsaa: (v: number) => `Cumulative GSAA of ${v.toFixed(2)} — ${v >= 0 ? "saving more goals than an average goalie would" : "below the average baseline"}.`,
    aGx: (t: string) => `Goals-per-chance quality (GxGC) rated "${t}".`,
    aStr: (s: string) => `Technical strengths: ${s}.`, aDev: (s: string) => `Development areas: ${s}.`,
  },
  it: {
    title: "Report Scouting Portiere", consent: "⚠ Consenso non registrato per questo atleta. Non condividere all'esterno senza autorizzazione esplicita.",
    name: "Nome", birthYear: "Anno di nascita", age: "età", category: "Categoria", catches: "Parata", left: "Sinistra", right: "Destra", height: "Altezza", period: "Periodo",
    onice: "Prestazione in partita", games: "Partite", gsaaTot: "GSAA (totale)", gaGame: "GA / gara",
    tech: "Profilo tecnico (vs categoria)", cat: "Categoria", overall: "Valutazione overall", strengths: "Punti di forza", development: "Da migliorare",
    assessment: "Valutazione", footer: "Generato da P35 Sports · Solo metriche oggettive. GSAA = gol parati sopra la media; GxGC = qualità sulle occasioni; SVG% = percentuale parate.",
    seasons: { season: "Stagione in corso", d90: "Ultimi 90 giorni", all: "Tutto lo storico" },
    aSv: (v: string, dp: number | null, n: number) => `Percentuale parate del ${v}${dp != null ? ` (${dp >= 0 ? "+" : ""}${dp.toFixed(1)}pp rispetto alla media di categoria)` : ""} su ${n} partite analizzate.`,
    aGsaa: (v: number) => `GSAA cumulativo di ${v.toFixed(2)} — ${v >= 0 ? "para più gol di un portiere medio" : "sotto la media di riferimento"}.`,
    aGx: (t: string) => `Qualità gol-su-occasione (GxGC): "${t}".`,
    aStr: (s: string) => `Punti di forza tecnici: ${s}.`, aDev: (s: string) => `Aree di sviluppo: ${s}.`,
  },
};

function ScoutReport({ goalie, period, oice, oiceBench, oTag, myAvg, benchAvg, myOverall, benchOverall, strengths, weaknesses, hasLab, hasSp }: {
  goalie: Row; period: "season" | "d90" | "all"; oice: any; oiceBench: any; oTag: [string, string] | null;
  myAvg: Record<string, number | null>; benchAvg: Record<string, number | null>; myOverall: number | null; benchOverall: number | null;
  strengths: { label: string; my: number | null; d: number | null }[]; weaknesses: { label: string; my: number | null; d: number | null }[];
  hasLab: boolean; hasSp: boolean;
}) {
  const [lang, setLang] = useState<"en" | "it">("en");
  const L = REPORT_I18N[lang];
  const age = goalie?.year_of_birth ? new Date().getFullYear() - goalie.year_of_birth : null;
  const consent = !!goalie?.consent_parent;
  const today = new Date().toISOString().slice(0, 10);

  const assessment: string[] = [];
  if (hasLab && oice.svg != null) {
    const dp = oiceBench.svg != null ? (oice.svg - oiceBench.svg) * 100 : null;
    assessment.push(L.aSv(pc(oice.svg), dp, oice.n));
    if (oice.gsaaTot != null) assessment.push(L.aGsaa(oice.gsaaTot));
    if (oice.gxgc != null && oTag) assessment.push(L.aGx(oTag[0]));
  }
  if (hasSp && strengths.length) assessment.push(L.aStr(strengths.map((s) => s.label).join(", ")));
  if (hasSp && weaknesses.length) assessment.push(L.aDev(weaknesses.map((s) => s.label).join(", ")));

  return (
    <div className="print-area">
      <div className="card">
        <div className="no-print" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <div className="scope-seg" style={{ display: "inline-flex", gap: 4 }}>
            <button className={"btn sm" + (lang === "it" ? "" : " ghost")} onClick={() => setLang("it")}>IT</button>
            <button className={"btn sm" + (lang === "en" ? "" : " ghost")} onClick={() => setLang("en")}>EN</button>
          </div>
          <button className="btn sm" onClick={() => window.print()}>🖨 Print / PDF</button>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderBottom: "2px solid var(--gold)", paddingBottom: 8 }}>
          <h2 style={{ margin: 0 }}>{L.title}</h2>
          <span className="muted" style={{ fontSize: 12, fontFamily: "var(--font-mono)" }}>P35 · {today}</span>
        </div>

        {!consent && (
          <div style={{ background: "rgba(224,103,90,.12)", border: "1px solid #e0675a", borderRadius: 8, padding: "8px 12px", margin: "12px 0", fontSize: 13 }}>
            {L.consent}
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", gap: 20, margin: "14px 0" }}>
          <ReportField label={L.name} value={goalie?.full_name || goalie?.last_name || "—"} />
          <ReportField label={L.birthYear} value={goalie?.year_of_birth ? `${goalie.year_of_birth}${age != null ? ` (${L.age} ${age})` : ""}` : "—"} />
          <ReportField label={L.category} value={goalie?.category || "—"} />
          <ReportField label={L.catches} value={goalie?.catches === "L" ? L.left : goalie?.catches === "R" ? L.right : "—"} />
          <ReportField label={L.height} value={goalie?.height_cm ? `${goalie.height_cm} cm` : "—"} />
          <ReportField label={L.period} value={L.seasons[period]} />
        </div>

        {hasLab && (
          <>
            <h3 style={{ margin: "14px 0 6px", fontSize: 14, textTransform: "uppercase", letterSpacing: ".06em", color: "var(--mut)" }}>{L.onice}</h3>
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
              <Kpi label={L.games} value={String(oice.n)} />
              <Kpi label="SVG%" value={pc(oice.svg)} sub={oiceBench.svg != null ? "cat. " + pc(oiceBench.svg) : undefined} good={oice.svg != null && oiceBench.svg != null ? oice.svg >= oiceBench.svg : undefined} />
              <Kpi label={L.gsaaTot} value={oice.gsaaTot != null ? oice.gsaaTot.toFixed(2) : "—"} good={oice.gsaaTot != null ? oice.gsaaTot >= 0 : undefined} />
              <Kpi label="GxGC" value={oice.gxgc != null ? oice.gxgc.toFixed(2) : "—"} sub={oTag ? oTag[0] : undefined} />
              <Kpi label={L.gaGame} value={oice.ga != null ? oice.ga.toFixed(2) : "—"} sub={oiceBench.ga != null ? "cat. " + oiceBench.ga.toFixed(2) : undefined} good={oice.ga != null && oiceBench.ga != null ? oice.ga <= oiceBench.ga : undefined} />
            </div>
          </>
        )}

        {hasSp && (
          <>
            <h3 style={{ margin: "18px 0 6px", fontSize: 14, textTransform: "uppercase", letterSpacing: ".06em", color: "var(--mut)" }}>{L.tech}</h3>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ flex: "1 1 320px", minWidth: 280 }}>
                <RadarChart
                  labels={SKILLS.map((s) => s[1])}
                  datasets={[
                    { label: goalie?.full_name || "Goalie", data: SKILLS.map(([k]) => myAvg[k] ?? 0), backgroundColor: "rgba(201,165,100,.25)", borderColor: "#c9a564", pointBackgroundColor: "#c9a564" },
                    { label: L.cat, data: SKILLS.map(([k]) => benchAvg[k] ?? 0), backgroundColor: "rgba(120,160,210,.12)", borderColor: "#6f93c0", pointBackgroundColor: "#6f93c0" },
                  ]}
                />
              </div>
              <div style={{ flex: "1 1 220px" }}>
                <div style={{ fontSize: 13, marginBottom: 6 }}>{L.overall}: <b>{myOverall != null ? myOverall.toFixed(2) : "—"}</b> <span className="muted">/ 5{benchOverall != null ? ` · cat. ${benchOverall.toFixed(2)}` : ""}</span></div>
                <div style={{ color: "var(--ok)", fontWeight: 700, fontSize: 12 }}>{L.strengths}</div>
                {strengths.map((s) => <div key={s.label} style={{ fontSize: 13 }}>{s.label} <span className="muted">{s.my?.toFixed(2)}</span></div>)}
                <div style={{ color: "#e0a23c", fontWeight: 700, fontSize: 12, marginTop: 6 }}>{L.development}</div>
                {weaknesses.map((s) => <div key={s.label} style={{ fontSize: 13 }}>{s.label} <span className="muted">{s.my?.toFixed(2)}</span></div>)}
              </div>
            </div>
          </>
        )}

        {assessment.length > 0 && (
          <>
            <h3 style={{ margin: "18px 0 6px", fontSize: 14, textTransform: "uppercase", letterSpacing: ".06em", color: "var(--mut)" }}>{L.assessment}</h3>
            <p style={{ fontSize: 13, lineHeight: 1.6, margin: 0 }}>{assessment.join(" ")}</p>
          </>
        )}

        <div className="muted" style={{ fontSize: 10, marginTop: 18, borderTop: "1px solid var(--line-soft)", paddingTop: 6 }}>{L.footer}</div>
      </div>
    </div>
  );
}

function ReportField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="muted" style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: ".4px" }}>{label}</div>
      <div style={{ fontWeight: 700, fontSize: 15 }}>{value}</div>
    </div>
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
