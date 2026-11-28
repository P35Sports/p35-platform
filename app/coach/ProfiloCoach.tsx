"use client";

/* Profilo coach — pane "Dati" (profiles: full_name, team_name, prefs, notes).
   I pane Collaboratori/Luoghi/Preferenze (sistema copertura coach) sono un
   modulo a sé, da portare più avanti. */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { sb } from "./sb";

type Row = any;

export function ProfiloCoach({ userId, userEmail }: { userId: string; userEmail: string }) {
  const [profile, setProfile] = useState<Row | null>(null);
  const [fullName, setFullName] = useState("");
  const [team, setTeam] = useState("");
  const [cats, setCats] = useState("");
  const [contact, setContact] = useState("");
  const [notes, setNotes] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    sb.from("profiles").select("*").eq("id", userId).maybeSingle().then(({ data }: { data: Row }) => {
      if (data) {
        setProfile(data);
        setFullName(data.full_name || "");
        setTeam(data.team_name || "");
        const p = data.prefs || {};
        setCats(p.cats || "");
        setContact(p.contact || "");
        setNotes(data.notes || "");
      }
      setLoaded(true);
    });
  }, [userId]);

  async function save() {
    const prefs = { ...(profile?.prefs || {}), cats: cats.trim() || null, contact: contact.trim() || null };
    const { error } = await sb.from("profiles").update({
      full_name: fullName.trim() || null,
      team_name: team.trim() || null,
      notes: notes.trim() || null,
      prefs,
    }).eq("id", userId);
    if (error) { setMsg("Errore: " + error.message); return; }
    setProfile((p: Row) => ({ ...p, prefs }));
    setMsg("Salvato ✓");
    setTimeout(() => setMsg(""), 2000);
  }

  if (!loaded) return <p className="muted">Caricamento…</p>;

  return (
    <section>
      <div className="card" style={{ maxWidth: 640 }}>
        <h3 style={{ marginTop: 0 }}>I tuoi dati</h3>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <label className="fld" style={{ flex: 1, minWidth: 160 }}><div className="lab">Nome</div><input value={fullName} onChange={(e) => setFullName(e.target.value)} /></label>
          <label className="fld" style={{ flex: 1, minWidth: 160 }}><div className="lab">Club / società</div><input value={team} onChange={(e) => setTeam(e.target.value)} /></label>
        </div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <label className="fld" style={{ flex: 1, minWidth: 160 }}><div className="lab">Categorie che segui</div><input value={cats} onChange={(e) => setCats(e.target.value)} placeholder="es. NL, U21E, U18E" /></label>
          <label className="fld" style={{ flex: 1, minWidth: 160 }}><div className="lab">Contatto</div><input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="email / telefono" /></label>
        </div>
        <label className="fld"><div className="lab">Email account</div><input value={userEmail} disabled /></label>
        <label className="fld"><div className="lab">Ruolo</div><input value={profile?.role || "coach"} disabled /></label>
      </div>

      <div className="card" style={{ maxWidth: 640 }}>
        <h3 style={{ marginTop: 0 }}>Note</h3>
        <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Appunti liberi…" style={{ width: "100%" }} />
        <button className="btn" style={{ marginTop: 10, width: "auto" }} onClick={save}>Salva</button>
        <div className="ok" style={{ marginTop: 8 }}>{msg}</div>
        <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>
          Collaboratori, luoghi e copertura coach (il sistema assistenti/disponibilità mensile) sono un modulo a sé,
          da portare più avanti.
        </p>
      </div>
    </section>
  );
}
