"use client";

/* ============================================================
   Risorse condivise (coach) — crea/modifica/elimina goalie_resources
   visibili agli atleti secondo lo scope (portiere/categoria/pubblica).
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { sb } from "./sb";

type Row = any;
const KINDS: [string, string][] = [
  ["training", "🏋️ Allenamento"],
  ["theory", "📘 Teoria"],
  ["video", "🎥 Video"],
  ["other", "📄 Altro"],
];
const SCOPES: [string, string][] = [
  ["goalie", "Un portiere"],
  ["category", "Una categoria"],
  ["public", "Tutti i miei portieri"],
];
const kindLbl = (k: string) => KINDS.find((x) => x[0] === k)?.[1] || k;
const scopeLbl = (s: string) => SCOPES.find((x) => x[0] === s)?.[1] || s;

export function RisorseCoach({ userId }: { userId: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [fKind, setFKind] = useState("");
  const [fScope, setFScope] = useState("");
  const [q, setQ] = useState("");
  const [dlg, setDlg] = useState<{ r?: Row } | null>(null);

  async function load() {
    const [rr, g] = await Promise.all([
      sb.from("goalie_resources").select("*").order("created_at", { ascending: false }),
      sb.from("goalies").select("id,full_name,last_name,category,extra_categories").is("merged_into", null).order("full_name"),
    ]);
    setRows(rr.data || []);
    setGoalies(g.data || []);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  const categories = useMemo(() => {
    const s = new Set<string>();
    goalies.forEach((g) => { if (g.category) s.add(g.category); (g.extra_categories || []).forEach((c: string) => c && s.add(c)); });
    return [...s].sort();
  }, [goalies]);

  const shown = rows.filter((r) => {
    if (fKind && r.kind !== fKind) return false;
    if (fScope && r.scope !== fScope) return false;
    if (q.trim()) {
      const ql = q.toLowerCase();
      if (!(r.title || "").toLowerCase().includes(ql) && !(r.description || "").toLowerCase().includes(ql)) return false;
    }
    return true;
  });

  const goalieName = (id: string) => {
    const g = goalies.find((x) => x.id === id);
    return g ? g.full_name || g.last_name : "portiere";
  };

  return (
    <section>
      <div className="card">
        <div className="toolbar">
          <h2 style={{ margin: 0 }}>📚 Risorse condivise</h2>
          <div style={{ flex: 1 }} />
          <button className="btn" onClick={() => setDlg({})}>+ Nuova risorsa</button>
        </div>
        <div className="toolbar" style={{ marginTop: 10 }}>
          <label className="fld">Tipo
            <select value={fKind} onChange={(e) => setFKind(e.target.value)}>
              <option value="">Tutti</option>
              {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="fld">Visibilità
            <select value={fScope} onChange={(e) => setFScope(e.target.value)}>
              <option value="">Tutte</option>
              {SCOPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="fld" style={{ flex: 1 }}>Cerca<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="titolo, descrizione…" /></label>
        </div>
      </div>

      {loading ? (
        <p className="muted">Caricamento…</p>
      ) : shown.length === 0 ? (
        <div className="card muted">Nessuna risorsa.</div>
      ) : (
        shown.map((r) => (
          <div key={r.id} className="card" style={{ display: "flex", alignItems: "start", gap: 10, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ fontWeight: 700 }}>{r.title}</div>
              {r.description && <div className="muted" style={{ fontSize: 13, marginTop: 3, whiteSpace: "pre-wrap" }}>{r.description}</div>}
              <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>
                {kindLbl(r.kind)} · {scopeLbl(r.scope)}
                {r.scope === "goalie" && r.goalie_id ? " · " + goalieName(r.goalie_id) : ""}
                {r.scope === "category" && r.category ? " · " + r.category : ""}
                {(r.tags || []).length ? " · " + (r.tags || []).join(", ") : ""}
              </div>
            </div>
            {r.url && <a className="btn ghost sm" href={r.url} target="_blank" rel="noopener" style={{ textDecoration: "none" }}>Apri</a>}
            <button className="btn ghost sm" onClick={() => setDlg({ r })}>Modifica</button>
          </div>
        ))
      )}

      {dlg && (
        <ResourceDialog
          userId={userId}
          r={dlg.r}
          goalies={goalies}
          categories={categories}
          onClose={() => setDlg(null)}
          reload={load}
        />
      )}
    </section>
  );
}

function ResourceDialog({
  userId,
  r,
  goalies,
  categories,
  onClose,
  reload,
}: {
  userId: string;
  r?: Row;
  goalies: Row[];
  categories: string[];
  onClose: () => void;
  reload: () => Promise<void>;
}) {
  const [title, setTitle] = useState(r?.title || "");
  const [desc, setDesc] = useState(r?.description || "");
  const [kind, setKind] = useState(r?.kind || "training");
  const [url, setUrl] = useState(r?.url || "");
  const [scope, setScope] = useState(r?.scope || "public");
  const [goalieId, setGoalieId] = useState(r?.goalie_id || "");
  const [category, setCategory] = useState(r?.category || "");
  const [tags, setTags] = useState((r?.tags || []).join(", "));
  const [err, setErr] = useState("");

  async function save() {
    if (!title.trim()) { setErr("Titolo obbligatorio"); return; }
    if (!url.trim()) { setErr("URL obbligatorio"); return; }
    if (scope === "goalie" && !goalieId) { setErr("Scegli il portiere"); return; }
    if (scope === "category" && !category.trim()) { setErr("Indica la categoria"); return; }
    const payload = {
      owner_id: userId,
      title: title.trim(),
      description: desc.trim() || null,
      url: url.trim(),
      kind,
      scope,
      goalie_id: scope === "goalie" ? goalieId : null,
      category: scope === "category" ? category.trim() : null,
      tags: tags.split(",").map((s: string) => s.trim()).filter(Boolean),
      updated_at: new Date().toISOString(),
    };
    const res = r
      ? await sb.from("goalie_resources").update(payload).eq("id", r.id)
      : await sb.from("goalie_resources").insert(payload);
    if (res.error) { setErr(res.error.message); return; }
    await reload();
    onClose();
  }

  async function del() {
    if (!r) return;
    if (!confirm("Eliminare questa risorsa?")) return;
    const { error } = await sb.from("goalie_resources").delete().eq("id", r.id);
    if (error) { setErr(error.message); return; }
    await reload();
    onClose();
  }

  return (
    <div className="dlg-overlay" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-h">{r ? "Modifica risorsa" : "Nuova risorsa"}</div>
        <div className="dlg-b">
          <label className="fld"><div className="lab">Titolo</div><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="es. Post-save recovery drills" /></label>
          <label className="fld"><div className="lab">Descrizione (opz.)</div><textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <label className="fld" style={{ minWidth: 140 }}><div className="lab">Tipo</div>
              <select value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
            <label className="fld" style={{ flex: 1, minWidth: 200 }}><div className="lab">URL</div><input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… (Drive, YouTube)" /></label>
          </div>
          <label className="fld"><div className="lab">Visibilità</div>
            <select value={scope} onChange={(e) => setScope(e.target.value)}>{SCOPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
          {scope === "goalie" && (
            <label className="fld"><div className="lab">Portiere</div>
              <select value={goalieId} onChange={(e) => setGoalieId(e.target.value)}>
                <option value="">— scegli —</option>
                {goalies.map((g) => <option key={g.id} value={g.id}>{g.full_name || g.last_name}</option>)}
              </select>
            </label>
          )}
          {scope === "category" && (
            <label className="fld"><div className="lab">Categoria</div>
              <input list="rescoach-cats" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="es. U18E" />
              <datalist id="rescoach-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
          )}
          <label className="fld"><div className="lab">Tag (opz., separati da virgola)</div><input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="footwork, mental, pre-partita" /></label>
          <div className="err">{err}</div>
        </div>
        <div className="dlg-f">
          {r && <button className="btn danger" style={{ width: "auto" }} onClick={del}>Elimina</button>}
          <div style={{ flex: 1 }} />
          <button className="btn ghost" onClick={onClose}>Annulla</button>
          <button className="btn" onClick={save}>Salva</button>
        </div>
      </div>
    </div>
  );
}
