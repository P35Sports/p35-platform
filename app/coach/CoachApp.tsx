"use client";

/* ============================================================
   Lato coach — shell. Fase coach, fetta 1: Calendario reale,
   resto dei tab come segnaposto. Letture/scritture sul DB esistente.
   ============================================================ */

import { useState } from "react";
import { Wordmark } from "@/app/components/Wordmark";
import { sb } from "./sb";
import { Calendario } from "./Calendario";
import { Energia } from "./Energia";
import { Roster } from "./Roster";
import { Presenze } from "./Presenze";
import { Assenze } from "./Assenze";
import { Partite } from "./Partite";
import { MyProgram } from "./MyProgram";
import { RisorseCoach } from "./RisorseCoach";
import { ProfiloCoach } from "./ProfiloCoach";
import { Season } from "./Season";
import { Gruppi } from "./Gruppi";
import { StaffCoach } from "./StaffCoach";

const TABS = [
  { v: "cal", label: "Calendario" },
  { v: "myprog", label: "Il mio programma" },
  { v: "energia", label: "Energia" },
  { v: "goalies", label: "Lista giocatori" },
  { v: "gruppi", label: "Gruppi" },
  { v: "staff", label: "Staff" },
  { v: "partite", label: "Partite" },
  { v: "stagione", label: "Season" },
  { v: "pres", label: "Presenze" },
  { v: "abs", label: "Assenze" },
  { v: "risorse", label: "Risorse" },
  { v: "profilo", label: "Profilo" },
];

export function CoachApp({ userId, userEmail }: { userId: string; userEmail: string }) {
  const [tab, setTab] = useState("cal");

  async function signOut() {
    await sb.auth.signOut();
    window.location.href = "/login";
  }

  return (
    <div className="coach-shell">
      <div className="coach-head">
        <Wordmark section="PLANNING" />
        <div className="coach-tabs">
          {TABS.map((t) => (
            <button
              key={t.v}
              className={"coach-tab" + (tab === t.v ? " active" : "")}
              onClick={() => setTab(t.v)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div style={{ flex: 1 }} />
        <span className="muted" style={{ fontSize: 12, fontFamily: "var(--font-mono)" }}>{userEmail}</span>
        <button className="btn ghost sm" onClick={signOut}>Esci</button>
      </div>

      {tab === "cal" && <Calendario userId={userId} />}
      {tab === "energia" && <Energia />}
      {tab === "goalies" && <Roster userId={userId} />}
      {tab === "gruppi" && <Gruppi userId={userId} />}
      {tab === "staff" && <StaffCoach userId={userId} />}
      {tab === "pres" && <Presenze userId={userId} />}
      {tab === "abs" && <Assenze userId={userId} />}
      {tab === "partite" && <Partite userId={userId} />}
      {tab === "myprog" && <MyProgram />}
      {tab === "risorse" && <RisorseCoach userId={userId} />}
      {tab === "profilo" && <ProfiloCoach userId={userId} userEmail={userEmail} />}
      {tab === "stagione" && <Season userId={userId} />}
    </div>
  );
}
