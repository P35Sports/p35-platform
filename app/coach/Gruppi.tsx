"use client";

/* ============================================================
   Gestione gruppi (coach) — roster di default per categoria.
   Sorgente unica: category_default_roster (CDR).
   Per ogni categoria, i portieri con due flag indipendenti:
   - allenamento (for_training)  → usato da Presenze
   - partita     (for_match)     → usato da Partite (convocabili)
   Una riga senza alcun flag viene rimossa (portiere fuori dal gruppo).
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useState } from "react";
import { sb } from "./sb";

type Row = any;

export function Gruppi({ userId, allowedCats = null }: { userId: string; allowedCats?: string[] | null }) {
  const [cats, setCats] = useState<Row[]>([]);
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [cdr, setCdr] = useState<Row[]>([]);
  const [sel, setSel] = useState<string>(""); // categories.code
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [addPick, setAddPick] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [c, g, r] = await Promise.all([
      sb.from("categories").select("id,code,display_name,tier,club_id,is_external,active,sort_order").eq("active", true).order("sort_order", { nullsFirst: false }),
      sb.from("goalies").select("id,full_name,last_name,is_own,club_id").is("merged_into", null).order("full_name"),
      sb.from("category_default_roster").select("id,category,goalie_id,for_training,for_match,club_id,owner_id"),
    ]);
    const cats = (c.data || []).filter((x: Row) => !allowedCats || allowedCats.includes(x.code));
    setCats(cats);
    setGoalies(g.data || []);
    setCdr(r.data || []);
    setSel((prev) => prev || cats[0]?.code || "");
    setLoading(false);
  }, [allowedCats]);

  useEffect(() => { load(); }, [load]);

  const cat = useMemo(() => cats.find((c) => c.code === sel), [cats, sel]);
  const rowsOf = (code: string) => cdr.filter((r) => r.category === code);
  const memberIds = useMemo(() => new Set(rowsOf(sel).map((r) => r.goalie_id)), [cdr, sel]); // eslint-disable-line react-hooks/exhaustive-deps
  const members = useMemo(
    () => goalies.filter((g) => memberIds.has(g.id)),
    [goalies, memberIds]
  );
  const addable = useMemo(
    () => goalies.filter((g) => !memberIds.has(g.id)),
    [goalies, memberIds]
  );
  const rowFor = (gid: string) => rowsOf(sel).find((r) => r.goalie_id === gid);

  // conteggi per la sidebar
  const countOf = (code: string) => {
    const rs = cdr.filter((r) => r.category === code);
    return { tr: rs.filter((r) => r.for_training).length, mt: rs.filter((r) => r.for_match).length };
  };

  async function setFlag(gid: string, field: "for_training" | "for_match", value: boolean) {
    if (!cat) return;
    setBusy(true);
    const existing = rowFor(gid);
    if (existing) {
      const nextTr = field === "for_training" ? value : existing.for_training;
      const nextMt = field === "for_match" ? value : existing.for_match;
      if (!nextTr && !nextMt) {
        const { error } = await sb.from("category_default_roster").delete().eq("id", existing.id);
        if (error) { alert(error.message); setBusy(false); return; }
        setCdr((p) => p.filter((r) => r.id !== existing.id));
      } else {
        const { error } = await sb.from("category_default_roster").update({ for_training: nextTr, for_match: nextMt }).eq("id", existing.id);
        if (error) { alert(error.message); setBusy(false); return; }
        setCdr((p) => p.map((r) => (r.id === existing.id ? { ...r, for_training: nextTr, for_match: nextMt } : r)));
      }
    } else {
      const ins = {
        owner_id: userId,
        club_id: cat.club_id ?? null,
        category: cat.code,
        goalie_id: gid,
        for_training: field === "for_training" ? value : false,
        for_match: field === "for_match" ? value : false,
      };
      const { data, error } = await sb.from("category_default_roster").insert(ins).select("id,category,goalie_id,for_training,for_match,club_id,owner_id").single();
      if (error) { alert(error.message); setBusy(false); return; }
      setCdr((p) => [...p, data]);
    }
    setBusy(false);
  }

  async function addGoalie(gid: string) {
    if (!gid) return;
    await setFlag(gid, "for_training", true); // default: entra come allenamento
    setAddPick("");
  }

  async function removeGoalie(gid: string) {
    const existing = rowFor(gid);
    if (!existing) return;
    if (!confirm("Togliere il portiere da questo gruppo?")) return;
    setBusy(true);
    const { error } = await sb.from("category_default_roster").delete().eq("id", existing.id);
    if (error) { alert(error.message); setBusy(false); return; }
    setCdr((p) => p.filter((r) => r.id !== existing.id));
    setBusy(false);
  }

  if (loading) return <section className="card muted">Caricamento…</section>;

  return (
    <section style={{ display: "grid", gridTemplateColumns: "minmax(180px, 220px) 1fr", gap: 14, alignItems: "start" }}>
      {/* Sidebar categorie */}
      <div className="card" style={{ padding: 10 }}>
        <div className="muted" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".5px", margin: "2px 6px 8px" }}>Gruppi</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {cats.map((c) => {
            const n = countOf(c.code);
            const active = c.code === sel;
            return (
              <button
                key={c.code}
                onClick={() => setSel(c.code)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  border: "1px solid " + (active ? "var(--gold)" : "transparent"),
                  background: active ? "rgba(201,165,100,.14)" : "transparent",
                  color: active ? "var(--gold)" : "var(--ink)",
                  borderRadius: 8,
                  padding: "7px 10px",
                  cursor: "pointer",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span style={{ fontWeight: 600, fontSize: 13 }}>
                  {c.code}
                  {c.is_external ? <span className="muted" style={{ fontSize: 10, marginLeft: 4 }}>est.</span> : null}
                </span>
                <span className="muted" style={{ fontSize: 10 }}>{n.tr}/{n.mt}</span>
              </button>
            );
          })}
        </div>
        <div className="muted" style={{ fontSize: 10, margin: "8px 6px 0" }}>conteggio: allenamento / partita</div>
      </div>

      {/* Dettaglio categoria */}
      <div className="card">
        {!cat ? (
          <p className="muted">Seleziona un gruppo.</p>
        ) : (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
              <h3 style={{ margin: 0 }}>{cat.display_name} <span className="muted" style={{ fontSize: 13 }}>({cat.code})</span></h3>
              <span className="muted" style={{ fontSize: 12 }}>{members.length} portieri nel gruppo</span>
            </div>
            <p className="muted" style={{ fontSize: 12, margin: "6px 0 12px" }}>
              Spunta dove ogni portiere fa parte del gruppo: <b>Allenamento</b> compare nelle presenze,
              <b> Partita</b> tra i convocabili. Togliendo entrambe, esce dal gruppo.
            </p>

            {members.length === 0 ? (
              <p className="muted" style={{ fontSize: 13 }}>Nessun portiere nel gruppo. Aggiungine uno qui sotto.</p>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: "left", color: "var(--mut)", fontSize: 11, textTransform: "uppercase", letterSpacing: ".4px" }}>
                    <th style={{ padding: "6px 4px" }}>Portiere</th>
                    <th style={{ padding: "6px 4px", textAlign: "center", width: 110 }}>Allenamento</th>
                    <th style={{ padding: "6px 4px", textAlign: "center", width: 90 }}>Partita</th>
                    <th style={{ padding: "6px 4px", width: 40 }} />
                  </tr>
                </thead>
                <tbody>
                  {members.map((g) => {
                    const r = rowFor(g.id);
                    return (
                      <tr key={g.id} style={{ borderTop: "1px solid var(--line-soft)" }}>
                        <td style={{ padding: "7px 4px", fontWeight: 600 }}>
                          {g.full_name || g.last_name}
                          {g.is_own ? <span className="muted" style={{ fontSize: 10, marginLeft: 6 }}>mio</span> : null}
                        </td>
                        <td style={{ padding: "7px 4px", textAlign: "center" }}>
                          <input type="checkbox" disabled={busy} checked={!!r?.for_training} onChange={(e) => setFlag(g.id, "for_training", e.target.checked)} style={{ width: "auto" }} />
                        </td>
                        <td style={{ padding: "7px 4px", textAlign: "center" }}>
                          <input type="checkbox" disabled={busy} checked={!!r?.for_match} onChange={(e) => setFlag(g.id, "for_match", e.target.checked)} style={{ width: "auto" }} />
                        </td>
                        <td style={{ padding: "7px 4px", textAlign: "center" }}>
                          <button className="btn ghost sm" title="Togli dal gruppo" disabled={busy} onClick={() => removeGoalie(g.id)}>✕</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 14, flexWrap: "wrap" }}>
              <select value={addPick} onChange={(e) => addGoalie(e.target.value)} disabled={busy} style={{ width: "auto", minWidth: 220 }}>
                <option value="">+ Aggiungi portiere al gruppo…</option>
                {addable.map((g) => (
                  <option key={g.id} value={g.id}>{g.full_name || g.last_name}{g.is_own ? " (mio)" : ""}</option>
                ))}
              </select>
              {busy && <span className="muted" style={{ fontSize: 12 }}>salvataggio…</span>}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
