"use client";

/* ============================================================
   Assenze (coach) — elenco di tutte le assenze dei portieri,
   con aggiungi/elimina. Il coach legge/scrive absences dei propri
   portieri (RLS abs_coach_all + trigger owner).
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { DOWS, ymd, parseYMD } from "@/lib/dates";
import { sb } from "./sb";

type Row = any;
const REASONS = ["scuola", "nazionale", "infortunio", "malattia", "vacanza", "altro"];

function reasonKind(r?: string): string {
  r = String(r || "").toLowerCase();
  if (r === "scuola") return "sch";
  if (r === "nazionale") return "naz";
  if (r === "infortunio" || r === "malattia") return "med";
  return "";
}

export function Assenze({ userId, allowedCats = null }: { userId: string; allowedCats?: string[] | null }) {
  const inScope = (g: Row) => !allowedCats || allowedCats.includes(g.category) || (g.extra_categories || []).some((c: string) => allowedCats!.includes(c));
  const [rows, setRows] = useState<Row[]>([]);
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [fReason, setFReason] = useState("");
  const [fGoalie, setFGoalie] = useState("");
  const [dlg, setDlg] = useState(false);

  async function load() {
    const [ab, g] = await Promise.all([
      sb.from("absences").select("*,goalies(full_name,last_name)").order("date_from", { ascending: false }),
      sb.from("goalies").select("id,full_name,last_name,category,owner_id").is("merged_into", null).order("full_name"),
    ]);
    setRows(ab.data || []);
    setGoalies((g.data || []).filter(inScope));
    setLoading(false);
  }
  useEffect(() => {
    load();
  }, []);

  const todayS = ymd(new Date());
  const shown = useMemo(
    () => rows.filter((a) => (!fReason || a.reason === fReason) && (!fGoalie || a.goalie_id === fGoalie)),
    [rows, fReason, fGoalie]
  );
  const upcoming = shown.filter((a) => a.date_to >= todayS);
  const past = shown.filter((a) => a.date_to < todayS).slice(0, 40);

  async function del(a: Row) {
    if (!confirm("Eliminare questa assenza?")) return;
    const { error } = await sb.from("absences").delete().eq("id", a.id);
    if (error) { alert(error.message); return; }
    await load();
  }

  const name = (a: Row) => a.goalies?.full_name || a.goalies?.last_name || "—";
  const period = (a: Row) => {
    const f = parseYMD(a.date_from), t = parseYMD(a.date_to);
    return a.date_from === a.date_to
      ? `${DOWS[f.getDay()]} ${f.getDate()}/${f.getMonth() + 1}`
      : `${f.getDate()}/${f.getMonth() + 1} → ${t.getDate()}/${t.getMonth() + 1}`;
  };

  const row = (a: Row) => (
    <div key={a.id} className={"absrow " + reasonKind(a.reason)}>
      <div style={{ flex: 1 }}>
        <b>{name(a)}</b> <span className="muted">· {a.reason} · {period(a)}</span>
        {a.note && <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{a.note}</div>}
      </div>
      <button className="btn ghost sm" onClick={() => del(a)}>✕</button>
    </div>
  );

  return (
    <section>
      <div className="card">
        <div className="toolbar">
          <label className="fld">
            Portiere
            <select value={fGoalie} onChange={(e) => setFGoalie(e.target.value)}>
              <option value="">— tutti —</option>
              {goalies.map((g) => <option key={g.id} value={g.id}>{g.full_name || g.last_name}</option>)}
            </select>
          </label>
          <label className="fld">
            Motivo
            <select value={fReason} onChange={(e) => setFReason(e.target.value)}>
              <option value="">— tutti —</option>
              {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <div style={{ flex: 1 }} />
          <span className="muted" style={{ fontSize: 12 }}>{shown.length} assenze</span>
          <button className="btn" onClick={() => setDlg(true)}>+ Assenza</button>
        </div>
      </div>

      {loading ? (
        <p className="muted">Caricamento…</p>
      ) : (
        <>
          <div className="card">
            <h3 style={{ margin: "0 0 10px" }}>Prossime / in corso</h3>
            {upcoming.length === 0 ? <p className="muted" style={{ fontSize: 13 }}>Nessuna.</p> : upcoming.map(row)}
          </div>
          <div className="card">
            <h3 style={{ margin: "0 0 10px" }}>Passate (ultime 40)</h3>
            {past.length === 0 ? <p className="muted" style={{ fontSize: 13 }}>Nessuna.</p> : past.map(row)}
          </div>
        </>
      )}

      {dlg && <AddAbsence userId={userId} goalies={goalies} onClose={() => setDlg(false)} reload={load} />}
    </section>
  );
}

function AddAbsence({
  userId,
  goalies,
  onClose,
  reload,
}: {
  userId: string;
  goalies: Row[];
  onClose: () => void;
  reload: () => Promise<void>;
}) {
  const today = ymd(new Date());
  const [gid, setGid] = useState("");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reason, setReason] = useState("scuola");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");

  async function save() {
    if (!gid) { setErr("Scegli un portiere."); return; }
    if (!from || !to) { setErr("Metti le date."); return; }
    if (from > to) { setErr("'Dal' deve precedere 'Al'."); return; }
    const { error } = await sb.from("absences").insert({
      owner_id: userId, goalie_id: gid, date_from: from, date_to: to, reason, note: note.trim() || null,
    });
    if (error) { setErr(error.message); return; }
    await reload();
    onClose();
  }

  return (
    <div className="dlg-overlay" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-h">Nuova assenza</div>
        <div className="dlg-b">
          <label className="fld">
            <div className="lab">Portiere</div>
            <select value={gid} onChange={(e) => setGid(e.target.value)}>
              <option value="">— scegli —</option>
              {goalies.map((g) => <option key={g.id} value={g.id}>{g.full_name || g.last_name}{g.category ? " · " + g.category : ""}</option>)}
            </select>
          </label>
          <label className="fld"><div className="lab">Dal</div><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="fld"><div className="lab">Al</div><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <label className="fld">
            <div className="lab">Motivo</div>
            <select value={reason} onChange={(e) => setReason(e.target.value)}>
              {REASONS.map((r) => <option key={r} value={r}>{r[0].toUpperCase() + r.slice(1)}</option>)}
            </select>
          </label>
          <label className="fld"><div className="lab">Nota (opz.)</div><input value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <div className="err">{err}</div>
        </div>
        <div className="dlg-f">
          <button className="btn ghost" onClick={onClose}>Annulla</button>
          <button className="btn" onClick={save}>Salva</button>
        </div>
      </div>
    </div>
  );
}
