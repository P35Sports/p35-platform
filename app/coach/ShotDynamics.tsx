"use client";
/* ============================================================
   Shot Dynamics (categoria) — Scout/Platform
   Riassunto della dinamica di tiro di una categoria: TUTTI i tiri
   (nostri portieri + avversari), heatmap spray dell'origine (ghiaccio)
   + griglia porta della destinazione, per situazione e stagione.
   Fonti read-only (security_invoker): v_cat_shot_rink / _net / _sit.
   NB: campione = partite tracciate, non l'intero campionato.
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useRef, useState } from "react";
import { sb } from "./sb";

type Row = any;
const CELL = 20;                 // deve combaciare col bin di v_cat_shot_rink
const VB_W = 520, VB_H = 620;
const GY = 140, GX = 260, PPM = 16;
const CREASE_R = 1.83 * PPM, FO_Y = GY + 6 * PPM, FO_R = 4.5 * PPM;
const FO_LX = GX - 6.7 * PPM, FO_RX = GX + 6.7 * PPM;
const BLUE_Y = GY + 17.28 * PPM, RED_Y = GY + 30 * PPM, GOAL_W = 1.83 * PPM;
const NETGRID = [["Alto sx", "Alto centro", "Alto dx"], ["Med sx", "5-hole", "Med dx"], ["Basso sx", "Basso centro", "Basso dx"]];
const ALL = "__ALL__";
const MIN_CHIP = 15;

// LUT YlOrRd con alpha (heatmap su ghiaccio bianco)
const LUT: [number, number, number, number][] = (() => {
  const stops: [number, number[]][] = [
    [0.0, [255, 255, 204, 0]], [0.2, [255, 237, 160, 120]], [0.4, [254, 178, 76, 165]],
    [0.6, [253, 141, 60, 195]], [0.8, [240, 59, 32, 215]], [1.0, [189, 0, 38, 230]],
  ];
  const out: [number, number, number, number][] = [];
  for (let i = 0; i < 256; i++) {
    const p = i / 255; let a = stops[0], b = stops[stops.length - 1];
    for (let j = 0; j < stops.length - 1; j++) if (p >= stops[j][0] && p <= stops[j + 1][0]) { a = stops[j]; b = stops[j + 1]; break; }
    const t = (p - a[0]) / ((b[0] - a[0]) || 1);
    out.push([
      Math.round(a[1][0] + (b[1][0] - a[1][0]) * t), Math.round(a[1][1] + (b[1][1] - a[1][1]) * t),
      Math.round(a[1][2] + (b[1][2] - a[1][2]) * t), Math.round(a[1][3] + (b[1][3] - a[1][3]) * t),
    ]);
  }
  return out;
})();

export function ShotDynamics({ allowedCats = null }: { allowedCats?: string[] | null }) {
  const [cats, setCats] = useState<string[]>([]);
  const [category, setCategory] = useState<string>("");
  const [seasons, setSeasons] = useState<string[]>([]);
  const [season, setSeason] = useState<string>("");
  const [rink, setRink] = useState<Row[]>([]);
  const [net, setNet] = useState<Row[]>([]);
  const [sit, setSit] = useState<Row[]>([]);
  const [selSit, setSelSit] = useState<string>(ALL);
  const [metric, setMetric] = useState<"shots" | "goals">("shots");
  const [loading, setLoading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // categorie disponibili (nello scope del coach)
  useEffect(() => {
    sb.from("v_cat_shot_sit").select("category").then(({ data }: { data: Row[] | null }) => {
      let cs = [...new Set((data || []).map((r) => r.category).filter(Boolean))].sort();
      if (allowedCats) cs = cs.filter((c) => allowedCats.includes(c));
      setCats(cs); setCategory((prev) => prev || cs[0] || "");
    });
  }, [allowedCats]);

  // stagioni per categoria
  useEffect(() => {
    if (!category) return;
    sb.from("v_cat_shot_sit").select("season").eq("category", category)
      .then(({ data }: { data: Row[] | null }) => {
        const ss = [...new Set((data || []).map((r) => r.season).filter(Boolean))].sort().reverse();
        setSeasons(ss); setSeason((prev) => (ss.includes(prev) ? prev : ss[0] || ""));
      });
  }, [category]);

  // dati della categoria+stagione
  useEffect(() => {
    if (!category || !season) { setRink([]); setNet([]); setSit([]); return; }
    setLoading(true);
    Promise.all([
      sb.from("v_cat_shot_rink").select("situation,cx,cy,shots,goals").eq("category", category).eq("season", season),
      sb.from("v_cat_shot_net").select("situation,net_zone,shots,goals").eq("category", category).eq("season", season),
      sb.from("v_cat_shot_sit").select("situation,shots,goals").eq("category", category).eq("season", season),
    ]).then(([r1, r2, r3]: any) => {
      setRink(r1.data || []); setNet(r2.data || []); setSit(r3.data || []);
      setSelSit(ALL); setLoading(false);
    });
  }, [category, season]);

  const sitSorted = useMemo(() => [...sit].sort((a, b) => b.shots - a.shots), [sit]);
  const totals = useMemo(() => {
    const rows = selSit === ALL ? sit : sit.filter((s) => s.situation === selSit);
    const shots = rows.reduce((a, r) => a + r.shots, 0);
    const goals = rows.reduce((a, r) => a + r.goals, 0);
    return { shots, goals, conv: shots ? (100 * goals / shots) : 0 };
  }, [sit, selSit]);

  // spray heatmap
  useEffect(() => {
    const cv = canvasRef.current; if (!cv) return; const ctx = cv.getContext("2d"); if (!ctx) return;
    cv.width = VB_W; cv.height = VB_H;
    ctx.clearRect(0, 0, VB_W, VB_H); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, VB_W, VB_H);
    const rows = selSit === ALL ? rink : rink.filter((r) => r.situation === selSit);
    const cell = new Map<string, number>(); let maxD = 1;
    for (const r of rows) {
      const k = r.cx + "," + r.cy;
      const v = (cell.get(k) || 0) + (metric === "shots" ? r.shots : r.goals);
      cell.set(k, v); if (v > maxD) maxD = v;
    }
    if (cell.size === 0) return;
    const t1 = document.createElement("canvas"); t1.width = VB_W; t1.height = VB_H; const c1 = t1.getContext("2d")!;
    cell.forEach((v, k) => { const [cx, cy] = k.split(",").map(Number); c1.fillStyle = `rgba(0,0,0,${(v / maxD).toFixed(3)})`; c1.fillRect(cx * CELL, cy * CELL, CELL, CELL); });
    const t2 = document.createElement("canvas"); t2.width = VB_W; t2.height = VB_H; const c2 = t2.getContext("2d")!;
    c2.filter = "blur(19px)"; c2.drawImage(t1, 0, 0); c2.filter = "none";
    const img = c2.getImageData(0, 0, VB_W, VB_H), d = img.data;
    let maxA = 1; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > maxA) maxA = d[i + 3];
    for (let i = 0; i < d.length; i += 4) {
      let t = d[i + 3] / maxA; t = Math.pow(t, 1.5);
      const c = LUT[Math.round(t * 255)];
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = t < 0.05 ? 0 : c[3];
    }
    c2.putImageData(img, 0, 0); ctx.drawImage(t2, 0, 0);
  }, [rink, selSit, metric]);

  // net grid
  const netZones = useMemo(() => {
    const rows = selSit === ALL ? net : net.filter((n) => n.situation === selSit);
    const z: Record<string, number> = {}; NETGRID.flat().forEach((k) => (z[k] = 0)); let max = 0; let unknown = 0;
    for (const r of rows) { const v = metric === "shots" ? r.shots : r.goals; if (!(r.net_zone in z)) { unknown += v; continue; } z[r.net_zone] += v; }
    Object.values(z).forEach((v) => (max = Math.max(max, v)));
    return { z, max, unknown };
  }, [net, selSit, metric]);

  const chips = useMemo(() => sitSorted.filter((s) => s.shots >= MIN_CHIP), [sitSorted]);

  return (
    <>
      <div className="card">
        <div className="toolbar">
          <label className="fld">Categoria
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {cats.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="fld">Stagione
            <select value={season} onChange={(e) => setSeason(e.target.value)}>
              {seasons.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
            <button className={"btn sm" + (metric === "shots" ? "" : " ghost")} onClick={() => setMetric("shots")}>Tiri</button>
            <button className={"btn sm" + (metric === "goals" ? "" : " ghost")} onClick={() => setMetric("goals")}>Goal</button>
          </div>
        </div>
        <div className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>
          {totals.shots} tiri · {totals.goals} goal · {totals.shots ? totals.conv.toFixed(1) : "0.0"}% conversione
          {selSit !== ALL ? " · " + selSit : ""} — solo partite tracciate, non l'intero campionato.
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
          <button className={"btn sm" + (selSit === ALL ? "" : " ghost")} onClick={() => setSelSit(ALL)}>Tutte</button>
          {chips.map((s) => (
            <button key={s.situation} className={"btn sm" + (selSit === s.situation ? "" : " ghost")} onClick={() => setSelSit(s.situation)}>
              {s.situation} ({s.shots})
            </button>
          ))}
        </div>
      </div>

      {loading ? <div className="card muted">Caricamento…</div> : (
        <div className="card" style={{ display: "flex", gap: 24, flexWrap: "wrap", justifyContent: "center" }}>
          {/* RINK — spray origine */}
          <div style={{ flex: "1 1 320px", maxWidth: 360 }}>
            <h3 style={{ margin: "0 0 8px", fontSize: 14, textTransform: "uppercase", letterSpacing: ".06em", color: "var(--mut)" }}>Origine tiri (spray)</h3>
            <div style={{ position: "relative", width: "100%", maxWidth: 340, aspectRatio: `${VB_W}/${VB_H}`, margin: "0 auto", border: "1.5px solid #c8445a", borderRadius: 38, overflow: "hidden", background: "#fff" }}>
              <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
              <svg viewBox={`0 0 ${VB_W} ${VB_H}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
                <line x1="0" y1={GY} x2="520" y2={GY} stroke="#c8445a" strokeWidth="2" />
                <path d={`M ${GX - CREASE_R} ${GY} A ${CREASE_R} ${CREASE_R} 0 0 1 ${GX + CREASE_R} ${GY}`} fill="none" stroke="#3a6db0" strokeWidth="1" />
                <polygon points={`${GX - GOAL_W / 2},${GY + 2} ${GX + GOAL_W / 2},${GY + 2} ${FO_RX},${FO_Y} ${FO_LX},${FO_Y}`} fill="none" stroke="#3a6db0" strokeWidth="1.2" strokeOpacity=".6" />
                <circle cx={FO_LX} cy={FO_Y} r={FO_R} fill="none" stroke="#c8445a" strokeWidth="1.8" />
                <circle cx={FO_LX} cy={FO_Y} r="3" fill="#c8445a" />
                <circle cx={FO_RX} cy={FO_Y} r={FO_R} fill="none" stroke="#c8445a" strokeWidth="1.8" />
                <circle cx={FO_RX} cy={FO_Y} r="3" fill="#c8445a" />
                <line x1="0" y1={BLUE_Y} x2="520" y2={BLUE_Y} stroke="#3a6db0" strokeWidth="7" strokeOpacity=".8" />
                <line x1="0" y1={RED_Y} x2="520" y2={RED_Y} stroke="#c8445a" strokeWidth="5" strokeDasharray="12,8" />
                <rect x={GX - GOAL_W / 2} y={GY - 8} width={GOAL_W} height="8" fill="none" stroke="#c8445a" strokeWidth="2.5" />
              </svg>
            </div>
            <div style={{ fontSize: 12, color: "var(--mut)", marginTop: 6, textAlign: "center" }}>
              Nucleo caldo = più {metric === "shots" ? "tiri" : "goal"}{selSit !== ALL ? " · " + selSit : ""}
            </div>
          </div>

          {/* NET GRID — destinazione */}
          <div style={{ flex: "1 1 240px", maxWidth: 300 }}>
            <h3 style={{ margin: "0 0 8px", fontSize: 14, textTransform: "uppercase", letterSpacing: ".06em", color: "var(--mut)" }}>Zona porta ({metric === "shots" ? "tiri" : "goal"})</h3>
            {netZones.max === 0 ? <div className="muted" style={{ fontSize: 13 }}>Nessuna zona porta registrata.</div> : (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
                {NETGRID.flat().map((lbl) => {
                  const v = netZones.z[lbl]; const t = netZones.max ? v / netZones.max : 0;
                  return (
                    <div key={lbl} style={{ padding: "14px 6px", borderRadius: 8, textAlign: "center", background: v ? `rgba(200,68,90,${(0.12 + 0.8 * t).toFixed(3)})` : "var(--panel2,#f3f4f6)", border: "1px solid var(--line,#e5e7eb)" }}>
                      <div style={{ fontSize: 20, fontWeight: 700 }}>{v}</div>
                      <div style={{ fontSize: 10, color: "var(--mut)" }}>{lbl}</div>
                    </div>
                  );
                })}
              </div>
            )}
            {netZones.unknown > 0 && <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>{netZones.unknown} senza zona esclusi.</div>}
          </div>
        </div>
      )}
    </>
  );
}
