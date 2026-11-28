"use client";

/* ============================================================
   I miei orari (assistente) — blocchi occupati.
   Settimanali ricorrenti (staff_schedule) + eccezioni una-tantum
   per i turnisti (staff_schedule_exception).
   weekday ISO: 1=lun ... 7=dom.
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { ymd } from "@/lib/dates";
import { sb } from "./sb";

type Row = any;
const WD = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"]; // index = iso-1

export function MyAvailability({ userId, clubId }: { userId: string; clubId: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [exc, setExc] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  // form settimanale
  const [wd, setWd] = useState(1);
  const [from, setFrom] = useState("09:00");
  const [to, setTo] = useState("17:00");
  const [label, setLabel] = useState("");

  // form eccezione
  const [exDate, setExDate] = useState(ymd(new Date()));
  const [exStatus, setExStatus] = useState<"busy" | "free">("busy");
  const [exFrom, setExFrom] = useState("");
  const [exTo, setExTo] = useState("");
  const [exLabel, setExLabel] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [a, b] = await Promise.all([
      sb.from("staff_schedule").select("*").eq("owner_id", userId).order("weekday").order("start_time"),
      sb.from("staff_schedule_exception").select("*").eq("owner_id", userId).gte("on_date", ymd(new Date())).order("on_date"),
    ]);
    setRows(a.data || []);
    setExc(b.data || []);
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  async function addWeekly() {
    if (to <= from) { alert("L'orario di fine deve essere dopo l'inizio."); return; }
    const { data, error } = await sb.from("staff_schedule").insert({
      owner_id: userId, club_id: clubId, weekday: wd, start_time: from, end_time: to, label: label || null,
    }).select("*").single();
    if (error) { alert(error.message); return; }
    setRows((p) => [...p, data]);
    setLabel("");
  }
  async function delWeekly(id: string) {
    const { error } = await sb.from("staff_schedule").delete().eq("id", id);
    if (error) { alert(error.message); return; }
    setRows((p) => p.filter((r) => r.id !== id));
  }

  async function addExc() {
    const payload: Row = { owner_id: userId, club_id: clubId, on_date: exDate, status: exStatus, label: exLabel || null,
      start_time: exFrom || null, end_time: exTo || null };
    if (payload.start_time && payload.end_time && payload.end_time <= payload.start_time) { alert("Orario fine dopo inizio."); return; }
    const { data, error } = await sb.from("staff_schedule_exception").insert(payload).select("*").single();
    if (error) { alert(error.message); return; }
    setExc((p) => [...p, data].sort((x, y) => x.on_date.localeCompare(y.on_date)));
    setExLabel(""); setExFrom(""); setExTo("");
  }
  async function delExc(id: string) {
    const { error } = await sb.from("staff_schedule_exception").delete().eq("id", id);
    if (error) { alert(error.message); return; }
    setExc((p) => p.filter((r) => r.id !== id));
  }

  if (loading) return <section className="card muted">Caricamento…</section>;

  const byDay: Record<number, Row[]> = {};
  for (const r of rows) (byDay[r.weekday] ||= []).push(r);

  return (
    <section>
      <div className="card">
        <h3 style={{ margin: 0 }}>I miei orari di lavoro</h3>
        <p className="muted" style={{ fontSize: 12, margin: "6px 0 0" }}>
          Inserisci i blocchi in cui sei <b>occupato</b> (lavoro, scuola, impegni). L&apos;allenatore li usa per sapere
          quando puoi essere presente. Per i turni che cambiano, usa le <b>eccezioni</b> qui sotto.
        </p>
      </div>

      {/* Settimanale */}
      <div className="card">
        <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Settimana tipo</h3>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 12 }}>
          <label className="fld">Giorno
            <select value={wd} onChange={(e) => setWd(parseInt(e.target.value))}>
              {WD.map((d, i) => <option key={i} value={i + 1}>{d}</option>)}
            </select>
          </label>
          <label className="fld">Da<input type="time" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="fld">A<input type="time" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <label className="fld">Etichetta<input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="lavoro, scuola…" /></label>
          <button className="btn sm" onClick={addWeekly}>+ Aggiungi</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
          {WD.map((d, i) => {
            const w = i + 1;
            return (
              <div key={w} style={{ border: "1px solid var(--line-soft)", borderRadius: 8, padding: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 6 }}>{d}</div>
                {(byDay[w] || []).length === 0 ? (
                  <span className="muted" style={{ fontSize: 11 }}>libero</span>
                ) : (
                  (byDay[w] || []).map((r) => (
                    <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, fontSize: 12, marginBottom: 3 }}>
                      <span>{r.start_time.slice(0, 5)}–{r.end_time.slice(0, 5)}{r.label ? " · " + r.label : ""}</span>
                      <button className="btn ghost sm" title="Rimuovi" onClick={() => delWeekly(r.id)}>✕</button>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Eccezioni */}
      <div className="card">
        <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Eccezioni (turni, cambi)</h3>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 12 }}>
          <label className="fld">Data<input type="date" value={exDate} onChange={(e) => setExDate(e.target.value)} /></label>
          <label className="fld">Stato
            <select value={exStatus} onChange={(e) => setExStatus(e.target.value as "busy" | "free")}>
              <option value="busy">Occupato</option>
              <option value="free">Libero (override)</option>
            </select>
          </label>
          <label className="fld">Da<input type="time" value={exFrom} onChange={(e) => setExFrom(e.target.value)} /></label>
          <label className="fld">A<input type="time" value={exTo} onChange={(e) => setExTo(e.target.value)} /></label>
          <label className="fld">Nota<input value={exLabel} onChange={(e) => setExLabel(e.target.value)} placeholder="turno, ferie…" /></label>
          <button className="btn sm" onClick={addExc}>+ Aggiungi</button>
        </div>
        <p className="muted" style={{ fontSize: 11, marginTop: 0 }}>Senza orari = tutto il giorno.</p>
        {exc.length === 0 ? (
          <span className="muted" style={{ fontSize: 12 }}>Nessuna eccezione futura.</span>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {exc.map((r) => (
              <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 13, borderTop: "1px solid var(--line-soft)", paddingTop: 4 }}>
                <span>
                  <b>{r.on_date}</b> · <span style={{ color: r.status === "free" ? "var(--ok)" : "var(--gold)" }}>{r.status === "free" ? "libero" : "occupato"}</span>
                  {r.start_time ? ` ${r.start_time.slice(0, 5)}–${(r.end_time || "").slice(0, 5)}` : " (tutto il giorno)"}
                  {r.label ? " · " + r.label : ""}
                </span>
                <button className="btn ghost sm" onClick={() => delExc(r.id)}>✕</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
