"use client";

/* ============================================================
   Panoramica squadra (coach) — tutti gli atleti su una pagina.
   Filtri: categoria · annata (anno nascita) · scope miei/tutti.
   Per ogni portiere: stato carico (ACWR), readiness 7g, ultimo carico.
   Legge daily_logs + session_feedback (scoped via RLS my_coach_goalie_ids).
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { ymd, addDays } from "@/lib/dates";
import { sb } from "./sb";

type Row = any;
const SRPE = (s: Row): number => (s.srpe != null ? s.srpe : (s.rpe || 0) * (s.duration_min || 0));

export function Panoramica({ allowedCats = null }: { allowedCats?: string[] | null }) {
  const inScope = (g: Row) => !allowedCats || allowedCats.includes(g.category) || (g.extra_categories || []).some((c: string) => allowedCats!.includes(c));
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [sess, setSess] = useState<Row[]>([]);
  const [logs, setLogs] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [fCat, setFCat] = useState("");
  const [fYear, setFYear] = useState("");

  useEffect(() => {
    (async () => {
      const from = ymd(addDays(new Date(), -35));
      const [g, sf, dl] = await Promise.all([
        sb.from("goalies").select("id,full_name,last_name,category,extra_categories,year_of_birth,plan_roster,is_own").is("merged_into", null).order("full_name"),
        sb.from("session_feedback").select("goalie_id,session_date,srpe,rpe,duration_min").gte("session_date", from),
        sb.from("daily_logs").select("goalie_id,log_date,readiness").gte("log_date", from),
      ]);
      setGoalies((g.data || []).filter(inScope));
      setSess(sf.data || []);
      setLogs(dl.data || []);
      setLoading(false);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const years = useMemo(() => [...new Set(goalies.map((g) => g.year_of_birth).filter(Boolean))].sort((a, b) => b - a), [goalies]);
  const cats = useMemo(() => [...new Set(goalies.flatMap((g) => [g.category, ...(g.extra_categories || [])]).filter(Boolean))].sort(), [goalies]);

  const now = new Date();
  const metricsOf = (gid: string) => {
    const mine = sess.filter((s) => s.goalie_id === gid);
    const sumBetween = (d0: number, d1: number) => {
      let t = 0;
      for (let i = d0; i < d1; i++) { const ds = ymd(addDays(now, -i)); t += mine.filter((s) => s.session_date === ds).reduce((a, s) => a + SRPE(s), 0); }
      return t;
    };
    const acute = sumBetween(0, 7);
    const chronic = sumBetween(0, 28) / 4;
    const acwr = chronic > 0 ? acute / chronic : null;
    const rLogs = logs.filter((l) => l.goalie_id === gid && l.readiness != null);
    const last7 = rLogs.filter((l) => l.log_date >= ymd(addDays(now, -7)));
    const rdy = last7.length ? last7.reduce((a, l) => a + Number(l.readiness), 0) / last7.length : null;
    return { acute, acwr, rdy, hasData: mine.length > 0 || rLogs.length > 0 };
  };

  const acwrColor = (acwr: number | null) => {
    if (acwr == null) return "var(--mut)";
    if (acwr > 1.6) return "#ef5a4d";
    if (acwr > 1.35) return "#e0a23c";
    if (acwr < 0.85) return "#35b0e6";
    return "#3fcf96";
  };

  const shown = goalies
    .filter((g) => (scope === "mine" ? g.plan_roster || g.is_own : true))
    .filter((g) => !fCat || g.category === fCat || (g.extra_categories || []).includes(fCat))
    .filter((g) => !fYear || String(g.year_of_birth) === fYear);

  return (
    <section>
      <div className="card">
        <div className="toolbar">
          <div className="seg">
            <button className={scope === "mine" ? "active" : ""} onClick={() => setScope("mine")}>👤 Miei</button>
            <button className={scope === "all" ? "active" : ""} onClick={() => setScope("all")}>📂 Tutti</button>
          </div>
          <label className="fld">Categoria
            <select value={fCat} onChange={(e) => setFCat(e.target.value)}>
              <option value="">— tutte —</option>
              {cats.map((c) => <option key={c as string} value={c as string}>{c as string}</option>)}
            </select>
          </label>
          <label className="fld">Annata
            <select value={fYear} onChange={(e) => setFYear(e.target.value)}>
              <option value="">— tutte —</option>
              {years.map((y) => <option key={y} value={String(y)}>{y}</option>)}
            </select>
          </label>
          <div style={{ flex: 1 }} />
          <span className="muted" style={{ fontSize: 12 }}>{shown.length} atleti</span>
        </div>
        <p className="muted" style={{ fontSize: 12, margin: "8px 0 0" }}>
          Colore = <b>ACWR</b> (rapporto carico acuto/cronico): verde ok · oro caricamento · rosso sovraccarico · azzurro scarico.
        </p>
      </div>

      {loading ? <p className="muted">Caricamento…</p> : shown.length === 0 ? (
        <div className="card muted">Nessun atleta con i filtri scelti.</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 10 }}>
          {shown.map((g) => {
            const m = metricsOf(g.id);
            return (
              <div key={g.id} className="card" style={{ padding: 12, borderLeft: `4px solid ${acwrColor(m.acwr)}` }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{g.full_name || g.last_name}</div>
                <div className="muted" style={{ fontSize: 11, marginBottom: 8 }}>{g.category || "—"}{g.year_of_birth ? " · " + g.year_of_birth : ""}</div>
                {!m.hasData ? (
                  <div className="muted" style={{ fontSize: 12 }}>nessun dato recente</div>
                ) : (
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                    <div>
                      <div className="muted" style={{ fontSize: 10, textTransform: "uppercase" }}>ACWR</div>
                      <div style={{ fontSize: 20, fontWeight: 800, color: acwrColor(m.acwr) }}>{m.acwr == null ? "—" : m.acwr.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="muted" style={{ fontSize: 10, textTransform: "uppercase" }}>Ready 7g</div>
                      <div style={{ fontSize: 20, fontWeight: 800 }}>{m.rdy == null ? "—" : m.rdy.toFixed(1)}</div>
                    </div>
                    <div>
                      <div className="muted" style={{ fontSize: 10, textTransform: "uppercase" }}>Car. 7g</div>
                      <div style={{ fontSize: 20, fontWeight: 800 }}>{Math.round(m.acute)}</div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
