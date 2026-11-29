"use client";

/* Season — spostamenti categoria per periodo (goalie_cat_overrides).
   Es. un portiere U16 che gioca U18 per un periodo: override add/remove. */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { ymd, parseYMD } from "@/lib/dates";
import { sb } from "./sb";

type Row = any;

export function Season({ userId, allowedCats = null }: { userId: string; allowedCats?: string[] | null }) {
  const inScope = (g: Row) => !allowedCats || allowedCats.includes(g.category) || (g.extra_categories || []).some((c: string) => allowedCats!.includes(c));
  const [rows, setRows] = useState<Row[]>([]);
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [dlg, setDlg] = useState(false);

  async function load() {
    const [ov, g] = await Promise.all([
      sb.from("goalie_cat_overrides").select("*,goalies(full_name,last_name)").order("date_from", { ascending: false }),
      sb.from("goalies").select("id,full_name,last_name,category,extra_categories").is("merged_into", null).order("full_name"),
    ]);
    setRows(ov.data || []);
    setGoalies((g.data || []).filter(inScope));
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  const categories = useMemo(() => {
    const s = new Set<string>();
    goalies.forEach((g) => { if (g.category) s.add(g.category); (g.extra_categories || []).forEach((c: string) => c && s.add(c)); });
    return [...s].sort();
  }, [goalies]);

  async function del(o: Row) {
    if (!confirm("Eliminare questo spostamento?")) return;
    const { error } = await sb.from("goalie_cat_overrides").delete().eq("id", o.id);
    if (error) { alert(error.message); return; }
    await load();
  }

  const name = (o: Row) => o.goalies?.full_name || o.goalies?.last_name || "—";
  const per = (o: Row) => `${parseYMD(o.date_from).getDate()}/${parseYMD(o.date_from).getMonth() + 1} → ${parseYMD(o.date_to).getDate()}/${parseYMD(o.date_to).getMonth() + 1}`;

  return (
    <section>
      <div className="card">
        <div className="toolbar">
          <h2 style={{ margin: 0 }}>Spostamenti categoria</h2>
          <span className="muted" style={{ fontSize: 12 }}>Aggiungi o togli un portiere da una categoria per un periodo (es. aggregato a una categoria superiore).</span>
          <div style={{ flex: 1 }} />
          <button className="btn" onClick={() => setDlg(true)}>+ Spostamento</button>
        </div>
      </div>

      {loading ? (
        <p className="muted">Caricamento…</p>
      ) : rows.length === 0 ? (
        <div className="card muted">Nessuno spostamento.</div>
      ) : (
        <div className="card">
          {rows.map((o) => (
            <div key={o.id} className={"absrow " + (o.mode === "add" ? "naz" : "")}>
              <div style={{ flex: 1 }}>
                <b>{name(o)}</b>{" "}
                <span className="muted">· {o.mode === "add" ? "aggiunto a" : "tolto da"} <b>{o.category}</b> · {per(o)}</span>
              </div>
              <button className="btn ghost sm" onClick={() => del(o)}>✕</button>
            </div>
          ))}
        </div>
      )}

      {dlg && <OverrideDialog userId={userId} goalies={goalies} categories={categories} onClose={() => setDlg(false)} reload={load} />}
    </section>
  );
}

function OverrideDialog({
  userId,
  goalies,
  categories,
  onClose,
  reload,
}: {
  userId: string;
  goalies: Row[];
  categories: string[];
  onClose: () => void;
  reload: () => Promise<void>;
}) {
  const today = ymd(new Date());
  const [gid, setGid] = useState("");
  const [mode, setMode] = useState("add");
  const [category, setCategory] = useState("");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [err, setErr] = useState("");

  async function save() {
    if (!gid) { setErr("Scegli un portiere."); return; }
    if (!category.trim()) { setErr("Indica la categoria."); return; }
    if (from > to) { setErr("'Dal' deve precedere 'Al'."); return; }
    const { error } = await sb.from("goalie_cat_overrides").insert({
      owner_id: userId, goalie_id: gid, mode, category: category.trim(), date_from: from, date_to: to,
    });
    if (error) { setErr(error.message); return; }
    await reload();
    onClose();
  }

  return (
    <div className="dlg-overlay" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-h">Nuovo spostamento categoria</div>
        <div className="dlg-b">
          <label className="fld"><div className="lab">Portiere</div>
            <select value={gid} onChange={(e) => setGid(e.target.value)}>
              <option value="">— scegli —</option>
              {goalies.map((g) => <option key={g.id} value={g.id}>{g.full_name || g.last_name}{g.category ? " · " + g.category : ""}</option>)}
            </select>
          </label>
          <label className="fld"><div className="lab">Azione</div>
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="add">Aggiungi alla categoria</option>
              <option value="remove">Togli dalla categoria</option>
            </select>
          </label>
          <label className="fld"><div className="lab">Categoria</div>
            <input list="season-cats" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="es. U18E" />
            <datalist id="season-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
          <label className="fld"><div className="lab">Dal</div><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="fld"><div className="lab">Al</div><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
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
