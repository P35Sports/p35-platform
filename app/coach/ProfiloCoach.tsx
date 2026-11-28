"use client";

/* Profilo coach — dati base del profilo (profiles). */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { sb } from "./sb";

type Row = any;

export function ProfiloCoach({ userId, userEmail }: { userId: string; userEmail: string }) {
  const [profile, setProfile] = useState<Row | null>(null);
  const [fullName, setFullName] = useState("");
  const [team, setTeam] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    sb.from("profiles").select("*").eq("id", userId).maybeSingle().then(({ data }: { data: Row }) => {
      if (data) {
        setProfile(data);
        setFullName(data.full_name || "");
        setTeam(data.team_name || "");
      }
      setLoaded(true);
    });
  }, [userId]);

  async function save() {
    const { error } = await sb.from("profiles").update({ full_name: fullName.trim() || null, team_name: team.trim() || null }).eq("id", userId);
    if (error) { setMsg("Errore: " + error.message); return; }
    setMsg("Salvato ✓");
    setTimeout(() => setMsg(""), 2000);
  }

  if (!loaded) return <p className="muted">Caricamento…</p>;

  return (
    <section>
      <div className="card" style={{ maxWidth: 520 }}>
        <h2 style={{ margin: "0 0 4px" }}>Il mio profilo</h2>
        <p className="muted" style={{ fontSize: 13, margin: "0 0 14px" }}>Dati del tuo account coach.</p>
        <label className="fld"><div className="lab">Email</div><input value={userEmail} disabled /></label>
        <label className="fld"><div className="lab">Nome</div><input value={fullName} onChange={(e) => setFullName(e.target.value)} /></label>
        <label className="fld"><div className="lab">Team / Club</div><input value={team} onChange={(e) => setTeam(e.target.value)} /></label>
        <label className="fld"><div className="lab">Ruolo</div><input value={profile?.role || "coach"} disabled /></label>
        <button className="btn" onClick={save}>Salva</button>
        <div className="ok" style={{ marginTop: 8 }}>{msg}</div>
      </div>
    </section>
  );
}
