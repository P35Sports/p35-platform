"use client";

/* ============================================================
   Staff / Assistant coaches & disponibilità (coach).
   Modello del planner P35: i coach vivono in profiles.prefs.coaches,
   le strutture per categoria in profiles.prefs.facByCat.
   Disponibilità MENSILE (giorno/orario/struttura) + assenze puntuali.
   Anteprima "Copertura" sui prossimi allenamenti ghiaccio.
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { DOW, MONTHS, ymd as ymdDate, addDays } from "@/lib/dates";
import { sb } from "./sb";
import { FACILITIES, coachCovers, type Coach, type FacByCat } from "@/lib/coverage";

type Row = any;
const WD_FULL = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"]; // JS getDay index

function nowYm(): string {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
function catsForFac(fbc: FacByCat, f: string): string {
  return Object.keys(fbc).filter((c) => Array.isArray(fbc[c]) && fbc[c].includes(f)).join(", ");
}

export function StaffCoach({ userId }: { userId: string }) {
  const [profile, setProfile] = useState<Row | null>(null);
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [facByCat, setFacByCat] = useState<FacByCat>({});
  const [sig, setSig] = useState(""); const [cor, setCor] = useState(""); const [res, setRes] = useState("");
  const [ym, setYm] = useState(nowYm());
  const [iceEvents, setIceEvents] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [clubId, setClubId] = useState<string>("");
  const [allCats, setAllCats] = useState<Row[]>([]);
  const [members, setMembers] = useState<Row[]>([]);
  const [acctDlg, setAcctDlg] = useState(false);

  // form nuovo coach
  const [nName, setNName] = useState(""); const [nRole, setNRole] = useState(""); const [nColor, setNColor] = useState("#3d9be1");
  const [dupN, setDupN] = useState(3);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: p }, me] = await Promise.all([
      sb.from("profiles").select("id, full_name, prefs").eq("id", userId).maybeSingle(),
      sb.from("club_members").select("club_id").eq("user_id", userId).in("role", ["head_coach", "team_manager"]).maybeSingle(),
    ]);
    setProfile(p || null);
    const prefs = p?.prefs || {};
    setCoaches(prefs.coaches || []);
    const fbc = prefs.facByCat || {};
    setFacByCat(fbc);
    setSig(catsForFac(fbc, "Sigirino")); setCor(catsForFac(fbc, "Cornèr")); setRes(catsForFac(fbc, "Reseghina"));
    const cid = me?.data?.club_id;
    setClubId(cid || "");
    if (cid) {
      const from = ymdDate(new Date()), to = ymdDate(addDays(new Date(), 21));
      const [{ data: ev }, { data: cats }, { data: mem }] = await Promise.all([
        sb.from("calendar_events")
          .select("id,event_date,event_type,category,title,start_time,end_time,location")
          .eq("club_id", cid).eq("event_type", "allenamento").gte("event_date", from).lte("event_date", to)
          .order("event_date").order("start_time"),
        sb.from("categories").select("code,display_name,sort_order").eq("active", true).order("sort_order", { nullsFirst: false }),
        sb.from("club_members").select("id,user_id,role,display_name,scope").eq("club_id", cid).in("role", ["assistant_coach", "coach", "team_manager"]).order("display_name"),
      ]);
      setIceEvents(ev || []);
      setAllCats(cats || []);
      setMembers(mem || []);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  function patchCoach(i: number, patch: Partial<Coach>) {
    setCoaches((p) => p.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  }
  function slotsOf(c: Coach): any[] { return (c.monthly && c.monthly[ym]) || []; }
  function setSlots(i: number, slots: any[]) {
    setCoaches((p) => p.map((c, j) => (j === i ? { ...c, monthly: { ...(c.monthly || {}), [ym]: slots } } : c)));
  }

  function addCoach() {
    if (!nName.trim()) return;
    setCoaches((p) => [...p, { id: "c" + Date.now().toString(36), name: nName.trim(), role: nRole.trim(), color: nColor, monthly: {}, absences: [] }]);
    setNName(""); setNRole("");
  }
  function addSelf() {
    if (coaches.some((c) => c.self)) { alert("Sei già nella lista."); return; }
    setCoaches((p) => [{ id: "me", name: profile?.full_name || "Io", role: "Head coach", color: "#e4322f", self: true, allPort: true, alwaysAvail: true, monthly: {}, absences: [] }, ...p]);
  }
  function removeCoach(i: number) { if (confirm("Rimuovere questo coach?")) setCoaches((p) => p.filter((_, j) => j !== i)); }

  async function toggleScopeCat(m: Row, code: string) {
    const cur: string[] = (m.scope?.categories) || [];
    const next = cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code];
    const scope = { ...(m.scope || {}), categories: next };
    const { error } = await sb.from("club_members").update({ scope }).eq("id", m.id);
    if (error) { alert(error.message); return; }
    setMembers((p) => p.map((x) => (x.id === m.id ? { ...x, scope } : x)));
  }
  const roleLabel = (r: string) => r === "assistant_coach" ? "Assistente" : r === "team_manager" ? "Team manager" : r === "coach" ? "Coach di squadra" : r;

  function copyPrev() {
    const [y, m] = ym.split("-").map(Number);
    const pd = new Date(y, m - 2, 1);
    const pym = pd.getFullYear() + "-" + String(pd.getMonth() + 1).padStart(2, "0");
    let copied = 0;
    setCoaches((p) => p.map((c) => {
      const prev = c.monthly?.[pym];
      if (prev && prev.length) { copied++; return { ...c, monthly: { ...(c.monthly || {}), [ym]: prev.map((s) => ({ ...s })) } }; }
      return c;
    }));
    setMsg(copied ? `Copiata disponibilità di ${copied} coach da ${pym}` : "Niente da copiare dal mese precedente");
    setTimeout(() => setMsg(""), 3000);
  }

  function duplicateForward() {
    const n = Math.max(1, Math.min(12, dupN || 1));
    const [y, m] = ym.split("-").map(Number);
    const targets: string[] = [];
    for (let k = 1; k <= n; k++) {
      const d = new Date(y, m - 1 + k, 1);
      targets.push(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"));
    }
    let count = 0;
    setCoaches((p) => p.map((c) => {
      const cur = c.monthly?.[ym];
      if (!cur || !cur.length) return c;
      count++;
      const monthly = { ...(c.monthly || {}) };
      targets.forEach((t) => { monthly[t] = cur.map((s) => ({ ...s })); });
      return { ...c, monthly };
    }));
    setMsg(count ? `Orari di ${ym} duplicati in ${targets.length} mesi (${targets[0]}…${targets[targets.length - 1]}) per ${count} coach — ricorda di salvare` : "Nessun orario in questo mese da duplicare");
    setTimeout(() => setMsg(""), 4000);
  }

  async function save() {
    setMsg("Salvataggio…");
    // ricostruisci facByCat dai tre campi
    const fbc: FacByCat = {};
    const add = (val: string, fac: string) => val.split(",").map((s) => s.trim()).filter(Boolean).forEach((c) => { (fbc[c] ||= []); if (!fbc[c].includes(fac)) fbc[c].push(fac); });
    add(sig, "Sigirino"); add(cor, "Cornèr"); add(res, "Reseghina");
    const prefs = { ...(profile?.prefs || {}), coaches, facByCat: fbc };
    const { error } = await sb.from("profiles").update({ prefs }).eq("id", userId);
    if (error) { setMsg("Errore: " + error.message); return; }
    setFacByCat(fbc);
    setMsg("Salvato ✓");
    setTimeout(() => setMsg(""), 2500);
  }

  if (loading) return <section className="card muted">Caricamento…</section>;

  return (
    <section>
      {/* Accessi staff (account + permessi) */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <h3 style={{ margin: 0 }}>Accessi staff</h3>
          <button className="btn sm" onClick={() => setAcctDlg(true)} disabled={!clubId}>+ Nuovo accesso</button>
        </div>
        <p className="muted" style={{ fontSize: 12, margin: "6px 0 8px" }}>
          Account con login. <b>Assistente</b> = vede solo allenamenti ghiaccio e valuta. <b>Coach di squadra</b> = vede solo le categorie assegnate qui sotto. <b>Team manager</b> = come lo staff.
        </p>
        {members.length === 0 ? (
          <span className="muted" style={{ fontSize: 13 }}>Nessun accesso staff ancora.</span>
        ) : members.map((m) => (
          <div key={m.id} style={{ borderTop: "1px solid var(--line-soft)", padding: "8px 0" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <b>{m.display_name || "—"}</b>
              <span className="pill" style={{ fontSize: 10 }}>{roleLabel(m.role)}</span>
            </div>
            {m.role === "coach" && (
              <div style={{ marginTop: 6 }}>
                <span className="muted" style={{ fontSize: 11 }}>Categorie visibili:</span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                  {allCats.map((c) => {
                    const on = ((m.scope?.categories) || []).includes(c.code);
                    return (
                      <button key={c.code} onClick={() => toggleScopeCat(m, c.code)}
                        style={{ fontSize: 11, padding: "2px 8px", borderRadius: 999, cursor: "pointer",
                          border: "1px solid " + (on ? "var(--gold)" : "var(--line-soft)"),
                          background: on ? "rgba(201,165,100,.16)" : "transparent",
                          color: on ? "var(--gold)" : "var(--mut)" }}>
                        {c.code}
                      </button>
                    );
                  })}
                </div>
                {((m.scope?.categories) || []).length === 0 && <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>Nessuna categoria → non vedrà nulla finché non ne assegni almeno una.</div>}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Strutture per categoria */}
      <div className="card">
        <h3 style={{ margin: 0 }}>Strutture per categoria</h3>
        <p className="muted" style={{ fontSize: 12, margin: "6px 0 8px" }}>
          Una categoria può stare in più strutture. Serve quando il luogo dell&apos;evento non è esplicito. Un assistente copre solo eventi che possono stare a Sigirino.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <label className="fld" style={{ flex: 1, minWidth: 150 }}>A Sigirino<input value={sig} onChange={(e) => setSig(e.target.value)} placeholder="es. U14, U12" /></label>
          <label className="fld" style={{ flex: 1, minWidth: 150 }}>A Cornèr<input value={cor} onChange={(e) => setCor(e.target.value)} placeholder="es. U16, U18, U21" /></label>
          <label className="fld" style={{ flex: 1, minWidth: 150 }}>A Reseghina<input value={res} onChange={(e) => setRes(e.target.value)} placeholder="es. U16, U18, U21" /></label>
        </div>
      </div>

      {/* Assistenti & disponibilità */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <h3 style={{ margin: 0 }}>Assistant coaches & disponibilità</h3>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <label className="fld" style={{ margin: 0 }}>Mese<input type="month" value={ym} onChange={(e) => setYm(e.target.value)} /></label>
            <button className="btn ghost sm" onClick={copyPrev}>Copia dal mese prec.</button>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
              <button className="btn ghost sm" onClick={duplicateForward}>Duplica nei prossimi</button>
              <input type="number" min={1} max={12} value={dupN} onChange={(e) => setDupN(parseInt(e.target.value) || 1)} style={{ width: 54 }} />
              <span className="muted" style={{ fontSize: 12 }}>mesi</span>
            </span>
          </div>
        </div>
        <p className="muted" style={{ fontSize: 12, margin: "6px 0 10px" }}>
          Disponibilità <b>mese per mese</b> (giorno, orario, struttura) — il piano cambia ogni mese. Le assenze valgono tutto l&apos;anno.
        </p>

        {/* aggiungi */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 12 }}>
          <label className="fld">Nome<input value={nName} onChange={(e) => setNName(e.target.value)} placeholder="Nome assistente" onKeyDown={(e) => { if (e.key === "Enter") addCoach(); }} /></label>
          <label className="fld">Ruolo<input value={nRole} onChange={(e) => setNRole(e.target.value)} placeholder="opz." /></label>
          <label className="fld">Colore<input type="color" value={nColor} onChange={(e) => setNColor(e.target.value)} style={{ width: 44, padding: 2, height: 32 }} /></label>
          <button className="btn sm" onClick={addCoach}>+ Assistente</button>
          <button className="btn ghost sm" onClick={addSelf}>+ Me (head)</button>
        </div>

        {coaches.length === 0 ? (
          <div className="muted" style={{ fontSize: 13 }}>Nessun assistente.</div>
        ) : coaches.map((c, i) => {
          const slots = slotsOf(c);
          return (
            <div key={c.id} style={{ border: "1px solid var(--line-soft)", borderRadius: 10, padding: 10, marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <span style={{ width: 13, height: 13, borderRadius: "50%", background: c.color || "#888", display: "inline-block" }} />
                <b style={{ flex: 1 }}>{c.name}{c.role ? " · " + c.role : ""}{c.self ? <span className="pill t-partita" style={{ fontSize: 9, marginLeft: 6 }}>tu</span> : null}</b>
                <input type="color" value={c.color || "#888888"} onChange={(e) => patchCoach(i, { color: e.target.value })} style={{ width: 40, padding: 2, height: 30 }} />
                <button className="btn ghost sm" onClick={() => removeCoach(i)}>Rimuovi</button>
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginBottom: 4, color: "var(--mut)" }}>
                <input type="checkbox" checked={!!c.allPort} onChange={(e) => patchCoach(i, { allPort: e.target.checked })} style={{ width: "auto", flex: "none" }} /> Copre sempre gli allenamenti portieri (senza categoria)
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginBottom: 8, color: "var(--mut)" }}>
                <input type="checkbox" checked={!!c.alwaysAvail} onChange={(e) => patchCoach(i, { alwaysAvail: e.target.checked })} style={{ width: "auto", flex: "none" }} /> ⭐ Sempre disponibile (copre tutto, esclusi i giorni di assenza)
              </label>

              <div style={{ fontSize: 11, color: "var(--mut)", textTransform: "uppercase", letterSpacing: ".5px", margin: "4px 0" }}>Disponibilità ({ym})</div>
              {slots.length === 0 && <div className="muted" style={{ fontSize: 12 }}>Nessuna disponibilità per questo mese.</div>}
              {slots.map((s, j) => (
                <div key={j} style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 4, flexWrap: "wrap" }}>
                  <select value={s.wd} onChange={(e) => { const n = [...slots]; n[j] = { ...s, wd: Number(e.target.value) }; setSlots(i, n); }} style={{ width: 110 }}>
                    {WD_FULL.map((d, k) => <option key={k} value={k}>{d}</option>)}
                  </select>
                  <input type="time" value={s.from || ""} onChange={(e) => { const n = [...slots]; n[j] = { ...s, from: e.target.value }; setSlots(i, n); }} style={{ width: 108 }} />
                  <span className="muted">→</span>
                  <input type="time" value={s.to || ""} onChange={(e) => { const n = [...slots]; n[j] = { ...s, to: e.target.value }; setSlots(i, n); }} style={{ width: 108 }} />
                  <select value={s.fac || ""} onChange={(e) => { const n = [...slots]; n[j] = { ...s, fac: e.target.value }; setSlots(i, n); }} style={{ width: 120 }}>
                    <option value="">— struttura —</option>
                    {FACILITIES.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                  <button className="btn ghost sm" onClick={() => setSlots(i, slots.filter((_, x) => x !== j))}>✕</button>
                </div>
              ))}
              <button className="btn sm" style={{ marginTop: 4 }} onClick={() => setSlots(i, [...slots, { wd: 1, from: "", to: "", fac: c.self ? "" : "Sigirino" }])}>+ disponibilità</button>

              <div style={{ fontSize: 11, color: "var(--mut)", textTransform: "uppercase", letterSpacing: ".5px", margin: "12px 0 4px" }}>🚫 Assenze puntuali</div>
              {(c.absences || []).length === 0 && <div className="muted" style={{ fontSize: 12 }}>Nessuna assenza.</div>}
              {(c.absences || []).map((a, k) => (
                <div key={k} style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 3, flexWrap: "wrap" }}>
                  <input type="date" value={a.from || ""} onChange={(e) => { const abs = [...(c.absences || [])]; abs[k] = { ...a, from: e.target.value }; patchCoach(i, { absences: abs }); }} style={{ width: 150 }} />
                  <span className="muted">→</span>
                  <input type="date" value={a.to || ""} onChange={(e) => { const abs = [...(c.absences || [])]; abs[k] = { ...a, to: e.target.value }; patchCoach(i, { absences: abs }); }} style={{ width: 150 }} />
                  <input value={a.reason || ""} onChange={(e) => { const abs = [...(c.absences || [])]; abs[k] = { ...a, reason: e.target.value }; patchCoach(i, { absences: abs }); }} placeholder="motivo (opz.)" style={{ flex: 1, minWidth: 120 }} />
                  <button className="btn ghost sm" onClick={() => patchCoach(i, { absences: (c.absences || []).filter((_, x) => x !== k) })}>✕</button>
                </div>
              ))}
              <button className="btn sm" style={{ marginTop: 4 }} onClick={() => patchCoach(i, { absences: [...(c.absences || []), { from: "", to: "", reason: "" }] })}>+ assenza</button>
            </div>
          );
        })}

        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
          <button className="btn" onClick={save}>Salva</button>
          {msg && <span className="muted" style={{ fontSize: 13 }}>{msg}</span>}
        </div>
      </div>

      {/* Anteprima copertura */}
      <div className="card">
        <h3 style={{ margin: "0 0 4px", fontSize: 15 }}>Copertura — prossimi allenamenti ghiaccio</h3>
        <p className="muted" style={{ fontSize: 12, margin: "0 0 10px" }}>Chi può coprire ogni allenamento (salva prima per aggiornare).</p>
        {iceEvents.length === 0 ? (
          <span className="muted" style={{ fontSize: 13 }}>Nessun allenamento ghiaccio nei prossimi 21 giorni.</span>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {iceEvents.map((e) => {
              const d = new Date(e.event_date + "T00:00:00");
              const covs = coaches.filter((c) => coachCovers(c, e, d, facByCat));
              return (
                <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, borderTop: "1px solid var(--line-soft)", paddingTop: 6, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 13 }}>
                    {DOW[d.getDay()]} {d.getDate()} {MONTHS[d.getMonth()].slice(0, 3)} · {(e.start_time || "").slice(0, 5)} {e.category ? "· " + e.category : ""} {e.location ? "· " + e.location : ""}
                  </span>
                  <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {covs.length === 0 ? <span className="muted" style={{ fontSize: 12 }}>nessuno</span> :
                      covs.map((c) => (
                        <span key={c.id} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12 }}>
                          <span style={{ width: 10, height: 10, borderRadius: "50%", background: c.color || "#888" }} />{c.name.split(" ")[0]}
                        </span>
                      ))}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {acctDlg && (
        <NewAccount clubId={clubId} allCats={allCats} onClose={() => setAcctDlg(false)} onDone={load} />
      )}
    </section>
  );
}

function NewAccount({ clubId, allCats, onClose, onDone }: { clubId: string; allCats: Row[]; onClose: () => void; onDone: () => void }) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("assistant_coach");
  const [cats, setCats] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ email: string; password: string; reused: boolean } | null>(null);

  function toggle(code: string) { setCats((p) => p.includes(code) ? p.filter((c) => c !== code) : [...p, code]); }

  async function create() {
    setErr("");
    if (!fullName.trim()) { setErr("Inserisci il nome."); return; }
    if (!email || !/.+@.+\..+/.test(email)) { setErr("Email non valida."); return; }
    if (role === "coach" && cats.length === 0) { setErr("Assegna almeno una categoria al coach di squadra."); return; }
    setBusy(true);
    const { data, error } = await sb.functions.invoke("create-staff", { body: { club_id: clubId, email, full_name: fullName, role } });
    const e = error?.message || (data as any)?.error;
    if (e) { setBusy(false); setErr(e); return; }
    const d = data as any;
    // imposta lo scope per il coach di squadra
    if (role === "coach" && d.user_id) {
      await sb.from("club_members").update({ scope: { categories: cats } }).eq("club_id", clubId).eq("user_id", d.user_id);
    }
    setBusy(false);
    setResult({ email: d.email || email, password: d.password_once || "", reused: !!d.reused });
    onDone();
  }

  return (
    <div className="dlg-overlay" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-h">Nuovo accesso staff</div>
        <div className="dlg-b">
          {!result ? (
            <>
              <label className="fld"><div className="lab">Nome e cognome</div><input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Mario Rossi" /></label>
              <label className="fld"><div className="lab">Email</div><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              <label className="fld"><div className="lab">Ruolo</div>
                <select value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="assistant_coach">Assistente (solo allenamenti ghiaccio)</option>
                  <option value="coach">Coach di squadra (solo le sue categorie)</option>
                  <option value="team_manager">Team manager (tutto il club)</option>
                </select>
              </label>
              {role === "coach" && (
                <div className="fld">
                  <div className="lab">Categorie della squadra</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {allCats.map((c) => {
                      const on = cats.includes(c.code);
                      return (
                        <button key={c.code} type="button" onClick={() => toggle(c.code)}
                          style={{ fontSize: 11, padding: "3px 9px", borderRadius: 999, cursor: "pointer",
                            border: "1px solid " + (on ? "var(--gold)" : "var(--line-soft)"),
                            background: on ? "rgba(201,165,100,.16)" : "transparent", color: on ? "var(--gold)" : "var(--mut)" }}>
                          {c.code}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="err">{err}</div>
            </>
          ) : result.reused ? (
            <p>Esisteva già un account con questa email: l&apos;ho collegato come staff del club.</p>
          ) : (
            <>
              <p>Account creato. Credenziali (mostrate una volta):</p>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 13, background: "var(--panel2)", padding: 10, borderRadius: 8 }}>
                <div>Email: {result.email}</div>
                <div>Password: {result.password}</div>
              </div>
            </>
          )}
        </div>
        <div className="dlg-f">
          {!result ? (
            <>
              <button className="btn ghost" onClick={onClose}>Annulla</button>
              <button className="btn" onClick={create} disabled={busy}>{busy ? "Creazione…" : "Crea"}</button>
            </>
          ) : (
            <button className="btn" onClick={onClose}>Chiudi</button>
          )}
        </div>
      </div>
    </div>
  );
}
