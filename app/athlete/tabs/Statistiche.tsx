"use client";

import { useCallback, useEffect, useState } from "react";
import { type Data, type Row } from "../shared";
import { sb } from "../sb";
import { LineChart, RadarChart } from "../charts";

const PLATFORM_URL = "https://p35-platform.vercel.app";

const SK: [string, string][] = [
  ["skating", "Skating"],
  ["speed", "Speed"],
  ["footwork", "Footwork"],
  ["laterality", "Lateralità"],
  ["box_control", "Box"],
  ["rebound_control", "Rimbalzi"],
  ["tracking", "Tracking"],
  ["performance", "Perform."],
  ["stickhandling", "Stick"],
];

function currentSeason(): string {
  const d = new Date(),
    y = d.getFullYear(),
    s = d.getMonth() >= 6 ? y : y - 1;
  return s + "-" + (s + 1);
}
function avgSkill(rows: Row[], k: string): number {
  const v = rows.map((r) => Number(r[k])).filter((x) => !isNaN(x) && x > 0);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
}

export function StatisticheTab({ data }: { data: Data }) {
  const { G } = data;
  const [seasons, setSeasons] = useState<string[]>([]);
  const [season, setSeason] = useState<string>(currentSeason());
  const [bioMetric, setBioMetric] = useState<"gfullev" | "gxgc" | "sp">("gfullev");
  const [GAMES, setGames] = useState<Row[]>([]);
  const [SPC, setSPC] = useState<Row[]>([]);
  const [SELF, setSelf] = useState<Row[]>([]);
  const [materials, setMaterials] = useState<Record<string, Row>>({});
  const [reportGame, setReportGame] = useState<Row | null>(null);
  const [selfGame, setSelfGame] = useState<Row | null>(null);

  // stagioni + materiali (una volta)
  useEffect(() => {
    let active = true;
    (async () => {
      const { data: sd } = await sb
        .from("goalie_lab_metrics")
        .select("season")
        .eq("goalie_id", G.id);
      const ss = [...new Set((sd || []).map((r: Row) => r.season).filter(Boolean))].sort().reverse();
      const cur = currentSeason();
      if (!ss.includes(cur)) ss.unshift(cur);
      if (!active) return;
      setSeasons(ss);
      setSeason(ss[0] || cur);

      const { data: md } = await sb
        .from("goalie_game_materials")
        .select("video_url,evaluation_url,shotmap_url,role,minutes_played,calendar_events(event_date,title)")
        .eq("goalie_id", G.id);
      const byDate: Record<string, Row> = {};
      (md || []).forEach((m: Row) => {
        const ev = m.calendar_events;
        if (ev && ev.event_date) byDate[ev.event_date] = { ...m, title: ev.title };
      });
      if (active) setMaterials(byDate);
    })();
    return () => {
      active = false;
    };
  }, [G.id]);

  const loadSeason = useCallback(
    async (s: string) => {
      const [lab, sp, self] = await Promise.all([
        sb
          .from("goalie_lab_metrics")
          .select("game_date,opponent,sog,goals_against,gfullev,gxgc,season")
          .eq("goalie_id", G.id)
          .eq("season", s)
          .order("game_date"),
        sb
          .from("goalie_sp_scores")
          .select(
            "session_date,opponent,sp_avg,skating,stickhandling,tracking,footwork,speed,box_control,rebound_control,laterality,performance"
          )
          .eq("goalie_id", G.id),
        sb.from("athlete_self_sp").select("*").eq("goalie_id", G.id),
      ]);
      setSPC(sp.data || []);
      setSelf(self.data || []);
      setGames((lab.data || []).filter((r: Row) => r.sog != null && r.sog > 0));
    },
    [G.id]
  );

  useEffect(() => {
    loadSeason(season);
  }, [season, loadSeason]);

  const nearestSP = (game: Row): Row | null => {
    let best: Row | null = null,
      bd = 99;
    SPC.forEach((s) => {
      const dd = Math.abs((+new Date(s.session_date) - +new Date(game.game_date)) / 86400000);
      if (dd <= 7 && dd < bd) {
        best = s;
        bd = dd;
      }
    });
    return best;
  };
  const selfFor = (game: Row): Row | undefined =>
    SELF.find((s) => s.game_date === game.game_date && (s.opponent || "") === (game.opponent || ""));

  // KPI
  const totSog = GAMES.reduce((a, r) => a + (r.sog || 0), 0);
  const totGa = GAMES.reduce((a, r) => a + (r.goals_against || 0), 0);
  const svPct = totSog ? (100 * (totSog - totGa)) / totSog : null;
  const gfeAvg = GAMES.length ? GAMES.reduce((a, r) => a + (r.gfullev || 0), 0) / GAMES.length : null;
  const gxAvg = GAMES.length ? GAMES.reduce((a, r) => a + (r.gxgc || 0), 0) / GAMES.length : null;

  // bio chart
  const bioLabels = GAMES.map((g) => g.game_date.slice(5) + (g.opponent ? " " + g.opponent.slice(0, 6) : ""));
  let bioData: (number | null)[], bioLabel: string, bioColor: string;
  if (bioMetric === "gxgc") {
    bioData = GAMES.map((g) => g.gxgc);
    bioLabel = "GxGC";
    bioColor = "#39c08a";
  } else if (bioMetric === "sp") {
    bioLabel = "SP (partite che hai valutato)";
    bioColor = "#e0a23c";
    bioData = GAMES.map((g) => {
      if (!selfFor(g)) return null;
      const s = nearestSP(g);
      return s ? Number(s.sp_avg) : null;
    });
  } else {
    bioData = GAMES.map((g) => g.gfullev);
    bioLabel = "GFullEv";
    bioColor = "#35b0e6";
  }

  // radar
  const radarLabels = SK.map((s) => s[1]);
  const radarDs: Row[] = [
    { label: "Io", data: SK.map((s) => avgSkill(SELF, s[0])), borderColor: "#35b0e6", backgroundColor: "rgba(53,176,230,.3)", pointRadius: 2 },
  ];
  if (SELF.length > 0)
    radarDs.push({ label: "Allenatore", data: SK.map((s) => avgSkill(SPC, s[0])), borderColor: "#e0a23c", backgroundColor: "rgba(224,162,60,.2)", pointRadius: 2 });

  // partite giocate (escludi backup)
  const playedGames = GAMES.filter((g) => {
    const ev = materials[g.game_date];
    return !(ev && ev.role === "Backup");
  });

  return (
    <section>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={{ margin: 0 }}>Le mie statistiche</h2>
          <label className="muted" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
            Stagione
            <select value={season} onChange={(e) => setSeason(e.target.value)} style={{ fontSize: 12, padding: "3px 6px", width: "auto" }}>
              {seasons.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="kpis" style={{ marginTop: 12 }}>
          <div className="kpi"><div className="k">Partite</div><div className="v">{GAMES.length}</div></div>
          <div className="kpi"><div className="k">SV%</div><div className="v">{svPct == null ? "—" : svPct.toFixed(1)}</div></div>
          <div className="kpi"><div className="k">GFullEv medio</div><div className="v">{gfeAvg == null ? "—" : gfeAvg.toFixed(1)}</div></div>
          <div className="kpi"><div className="k">GxGC medio</div><div className="v">{gxAvg == null ? "—" : gxAvg.toFixed(1)}</div></div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>Bioritmo sportivo</h3>
          <div className="seg">
            <button className={bioMetric === "gfullev" ? "active" : ""} onClick={() => setBioMetric("gfullev")}>GFullEv</button>
            <button className={bioMetric === "gxgc" ? "active" : ""} onClick={() => setBioMetric("gxgc")}>GxGC</button>
            <button className={bioMetric === "sp" ? "active" : ""} onClick={() => setBioMetric("sp")}>SP</button>
          </div>
        </div>
        {GAMES.length === 0 ? (
          <p className="muted" style={{ textAlign: "center", padding: "14px 0" }}>Nessuna partita in questa stagione.</p>
        ) : (
          <LineChart
            labels={bioLabels}
            datasets={[{ label: bioLabel, data: bioData, borderColor: bioColor, backgroundColor: bioColor + "33", tension: 0.35, spanGaps: true, pointRadius: 3, fill: true }]}
          />
        )}
        <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>La linea mostra la tua forma partita dopo partita.</div>
      </div>

      <div className="card">
        <h3>Le mie skill — io vs allenatore</h3>
        <RadarChart labels={radarLabels} datasets={radarDs} />
        <div className="muted" style={{ fontSize: 12, textAlign: "center", marginTop: 4 }}>
          {SELF.length > 0
            ? "Media stagione: tua autovalutazione vs valutazione dell'allenatore."
            : "Valuta almeno una partita (sotto) per sbloccare il confronto con l'allenatore."}
        </div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 10px" }}>Le mie partite (stagione)</h3>
        {playedGames.length === 0 && (
          <p className="muted" style={{ padding: "14px 0", textAlign: "center" }}>Nessuna partita giocata in questa stagione.</p>
        )}
        {playedGames
          .slice()
          .reverse()
          .map((g, i) => {
            const self = selfFor(g);
            const ev = materials[g.game_date];
            const title = ev?.title || (g.opponent ? `vs ${g.opponent}` : "Partita");
            return (
              <div key={i} className="wix-card">
                <div className="wix-title">
                  {title}
                  {ev?.role === "Backup" && <span className="wix-role">Back-up</span>}
                  {ev?.role === "Reliever" && <span className="wix-role">Reliever</span>}
                  {ev?.minutes_played ? <span className="wix-min">{ev.minutes_played}′</span> : null}
                </div>
                <div className="wix-date">{g.game_date}</div>
                {ev?.video_url && (
                  <a href={ev.video_url} target="_blank" rel="noopener" className="wix-watch">🎥 Watch the game</a>
                )}
                {(ev?.shotmap_url || ev?.evaluation_url || (G.online_coaching && PLATFORM_URL)) && (
                  <div className="wix-doc-row">
                    {ev?.shotmap_url && <a href={ev.shotmap_url} target="_blank" rel="noopener" className="wix-link">Shotmap</a>}
                    {ev?.evaluation_url && <a href={ev.evaluation_url} target="_blank" rel="noopener" className="wix-link">Scheda di valutazione</a>}
                    {G.online_coaching && PLATFORM_URL && (
                      <a
                        href={`${PLATFORM_URL}?view=athlete&gid=${encodeURIComponent(G.id)}&date=${encodeURIComponent(g.game_date)}&t=stats`}
                        target="_blank"
                        rel="noopener"
                        className="wix-link"
                      >
                        Statistics
                      </a>
                    )}
                  </div>
                )}
                <div className="wix-actions">
                  <button className="btn sm" onClick={() => setReportGame(g)}>📋 Report</button>
                  <button className="btn sm" onClick={() => setSelfGame(g)}>{self ? "✓ Valuta" : "Valuta partita"}</button>
                </div>
              </div>
            );
          })}
      </div>

      {reportGame && <GameReportDialog G={G} g={reportGame} onClose={() => setReportGame(null)} />}
      {selfGame && (
        <SelfEvalDialog
          G={G}
          g={selfGame}
          existing={selfFor(selfGame)}
          nearestSP={nearestSP(selfGame)}
          onClose={() => setSelfGame(null)}
          onSaved={() => loadSeason(season)}
        />
      )}
    </section>
  );
}

/* ---------- Dialog report partita ---------- */
function GameReportDialog({ G, g, onClose }: { G: Row; g: Row; onClose: () => void }) {
  const [html, setHtml] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      const [bxRes, labRes, spRes, ratRes] = await Promise.all([
        sb.from("game_goalie_boxscore").select("*").eq("goalie_id", G.id).eq("game_date", g.game_date).eq("opponent", g.opponent || "").maybeSingle(),
        sb.from("goalie_lab_metrics").select("*").eq("goalie_id", G.id).eq("game_date", g.game_date).maybeSingle(),
        sb.from("goalie_sp_scores").select("*").eq("goalie_id", G.id).eq("session_date", g.game_date).maybeSingle(),
        sb.from("session_coach_ratings").select("*").eq("goalie_id", G.id).eq("session_date", g.game_date).maybeSingle(),
      ]);
      if (!active) return;
      setHtml({ bx: bxRes.data, lab: labRes.data, sp: spRes.data, rat: ratRes.data });
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [G.id, g.game_date, g.opponent]);

  const bx = html?.bx,
    lab = html?.lab,
    sp = html?.sp,
    rat = html?.rat;
  const sog = bx ? bx.s1 + bx.s2 + bx.s3 + (bx.sot || 0) : lab?.sog || 0;
  const ga = bx ? bx.g1 + bx.g2 + bx.g3 + (bx.got || 0) : lab?.goals_against || 0;
  const sv = sog > 0 ? (((sog - ga) / sog) * 100).toFixed(1) + "%" : "—";
  const nothing = !bx && !lab && !sp && !rat;

  const spCell = (l: string, v: Row, c: string) => (
    <div style={{ background: c + "22", border: "1px solid " + c, borderRadius: 8, padding: 8, textAlign: "center" }}>
      <div className="muted" style={{ fontSize: 10 }}>{l}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: c }}>{v ? Number(v).toFixed(1) : "—"}</div>
    </div>
  );
  const chip = (l: string, v: Row, c: string) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "4px 10px", background: c + "22", border: "1px solid " + c, borderRadius: 12, fontSize: 12 }}>
      <span className="muted" style={{ fontSize: 10 }}>{l}</span>
      <b style={{ color: c }}>{v || "—"}</b>
    </span>
  );

  return (
    <div className="dlg-overlay" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-h">Report partita — {g.game_date.slice(5)}{g.opponent ? " · " + g.opponent : ""}</div>
        <div className="dlg-b">
          {loading && <p className="muted">Carico…</p>}
          {!loading && nothing && (
            <p className="muted" style={{ textAlign: "center", padding: "20px 0" }}>Nessun dato disponibile per questa partita.</p>
          )}
          {!loading && !nothing && (
            <>
              <div className="kpis" style={{ marginBottom: 12 }}>
                <div className="kpi"><div className="k">Save %</div><div className="v" style={{ color: "#3fcf96" }}>{sv}</div></div>
                <div className="kpi"><div className="k">SOG / GA</div><div className="v">{sog}<span className="muted" style={{ fontSize: 16 }}> / </span>{ga}</div></div>
                {lab && <div className="kpi"><div className="k">GFullEv</div><div className="v" style={{ color: "#35b0e6" }}>{Number(lab.gfullev || 0).toFixed(1)}</div></div>}
                {lab && <div className="kpi"><div className="k">GxGC</div><div className="v" style={{ color: "#e0a23c" }}>{Number(lab.gxgc || 0).toFixed(2)}</div></div>}
              </div>

              {bx && (
                <>
                  <h3 style={{ margin: "14px 0 6px" }}>Periodi</h3>
                  <table>
                    <thead>
                      <tr><th>Periodo</th><th>Tiri</th><th>Gol</th><th>SV%</th></tr>
                    </thead>
                    <tbody>
                      {[["1°", bx.s1, bx.g1], ["2°", bx.s2, bx.g2], ["3°", bx.s3, bx.g3]].map(([l, s, gg]: Row, i: number) => (
                        <tr key={i}>
                          <td>{l}</td>
                          <td style={{ textAlign: "center" }}>{s}</td>
                          <td style={{ textAlign: "center" }}>{gg}</td>
                          <td style={{ textAlign: "center", fontWeight: 700 }}>{s > 0 ? Math.round(((s - gg) / s) * 100) + "%" : "—"}</td>
                        </tr>
                      ))}
                      {(bx.sot || bx.got) ? (
                        <tr>
                          <td>OT</td>
                          <td style={{ textAlign: "center" }}>{bx.sot || 0}</td>
                          <td style={{ textAlign: "center" }}>{bx.got || 0}</td>
                          <td style={{ textAlign: "center", fontWeight: 700 }}>{bx.sot > 0 ? Math.round(((bx.sot - bx.got) / bx.sot) * 100) + "%" : "—"}</td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </>
              )}

              {sp && (
                <>
                  <h3 style={{ margin: "14px 0 6px" }}>Valutazione dell&apos;allenatore</h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 6, marginBottom: 8 }}>
                    {spCell("SP totale", sp.sp_avg, "#cbb27a")}
                    {spCell("Skating", sp.skating, "#35b0e6")}
                    {spCell("Tracking", sp.tracking, "#3fcf96")}
                    {spCell("Box", sp.box_control, "#e0a23c")}
                    {spCell("Rebound", sp.rebound_control, "#8b6cf5")}
                    {spCell("Performance", sp.performance, "#ef5a4d")}
                  </div>
                  {sp.note && (
                    <div className="muted" style={{ fontSize: 12, fontStyle: "italic", padding: 8, background: "var(--panel2)", borderRadius: 8 }}>« {sp.note} »</div>
                  )}
                </>
              )}

              {rat && (
                <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {chip("💪 Impegno", rat.effort, "#3fcf96")}
                  {chip("🔥 Intensità", rat.intensity, "#e0a23c")}
                  {chip("🥅 Tecnica", rat.technical, "#35b0e6")}
                </div>
              )}
            </>
          )}
        </div>
        <div className="dlg-f">
          <button className="btn ghost" onClick={onClose}>Chiudi</button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Dialog autovalutazione ---------- */
function SelfEvalDialog({
  G,
  g,
  existing,
  nearestSP,
  onClose,
  onSaved,
}: {
  G: Row;
  g: Row;
  existing?: Row;
  nearestSP: Row | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const init: Record<string, number> = {};
  SK.forEach((s) => (init[s[0]] = existing ? existing[s[0]] ?? 3 : 3));
  const [vals, setVals] = useState<Record<string, number>>(init);
  const [err, setErr] = useState("");
  const [savedMsg, setSavedMsg] = useState(existing ? true : false);

  async function save() {
    const p: Row = { goalie_id: G.id, game_date: g.game_date, opponent: g.opponent || "" };
    SK.forEach((s) => (p[s[0]] = Number(vals[s[0]])));
    p.updated_at = new Date().toISOString();
    const { error } = await sb.from("athlete_self_sp").upsert(p, { onConflict: "goalie_id,game_date,opponent" });
    if (error) {
      setErr(error.message);
      return;
    }
    setSavedMsg(true);
    onSaved();
  }

  return (
    <div className="dlg-overlay" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-h">Autovalutazione — {g.game_date.slice(5)}{g.opponent ? " · " + g.opponent : ""}</div>
        <div className="dlg-b">
          <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
            Dai un voto 0.5–5 su ogni abilità. Dopo aver salvato vedrai il voto del tuo allenatore.
          </p>
          {SK.map((s) => (
            <label key={s[0]} className="fld">
              <div className="lab">
                <span>{s[1]}</span>
                <span className="v">{vals[s[0]]}</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="5"
                step="0.5"
                value={vals[s[0]]}
                onChange={(e) => setVals((p) => ({ ...p, [s[0]]: Number(e.target.value) }))}
              />
            </label>
          ))}
          {savedMsg && (
            <div style={{ marginTop: 6, padding: 11, background: "var(--panel2)", borderRadius: 11 }}>
              <div style={{ fontWeight: 700 }}>
                {nearestSP
                  ? "Voto allenatore (SP): " + Number(nearestSP.sp_avg).toFixed(2) + " — confronta col radar."
                  : "L'allenatore non ha ancora valutato questa partita."}
              </div>
            </div>
          )}
          <div className="err">{err}</div>
        </div>
        <div className="dlg-f">
          <button className="btn ghost" onClick={onClose}>Chiudi</button>
          <button className="btn" onClick={save}>Salva</button>
        </div>
      </div>
    </div>
  );
}
