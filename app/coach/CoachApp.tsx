"use client";

/* ============================================================
   Lato coach — shell. Fase coach, fetta 1: Calendario reale,
   resto dei tab come segnaposto. Letture/scritture sul DB esistente.
   ============================================================ */

import { useEffect, useState } from "react";
import { Wordmark } from "@/app/components/Wordmark";
import { sb } from "./sb";
import { Calendario } from "./Calendario";
import { Energia } from "./Energia";
import { CoachPalestra } from "./CoachPalestra";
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
import { Platform } from "./Platform";
import { Panoramica } from "./Panoramica";

const TABS = [
  { v: "cal", label: "Calendario" },
  { v: "myprog", label: "Il mio programma" },
  { v: "panoramica", label: "Panoramica" },
  { v: "energia", label: "Energia" },
  { v: "palestra", label: "Palestra" },
  { v: "platform", label: "Platform" },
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
  const [role, setRole] = useState<string>("");
  const [allowedCats, setAllowedCats] = useState<string[] | null>(null);

  useEffect(() => {
    sb.from("club_members").select("role, scope").eq("user_id", userId)
      .in("role", ["head_coach", "team_manager", "coach"]).maybeSingle()
      .then(({ data }: { data: { role: string; scope: Record<string, unknown> | null } | null }) => {
        const r = data?.role || "";
        setRole(r);
        const cats = (data?.scope as { categories?: string[] } | null)?.categories;
        setAllowedCats(r === "coach" && Array.isArray(cats) && cats.length ? cats : null);
      });
  }, [userId]);

  const isHead = role === "head_coach" || role === "team_manager";
  // Il coach di squadra non gestisce staff; nasconde il tab Staff.
  const tabs = TABS.filter((t) => t.v !== "staff" || isHead);

  async function signOut() {
    await sb.auth.signOut();
    window.location.href = "/login";
  }

  return (
    <div className="coach-shell">
      <div className="coach-head">
        <Wordmark section="PLANNING" />
        <div className="coach-tabs">
          {tabs.map((t) => (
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

      {tab === "cal" && <Calendario userId={userId} allowedCats={allowedCats} />}
      {tab === "panoramica" && <Panoramica allowedCats={allowedCats} />}
      {tab === "energia" && <Energia allowedCats={allowedCats} />}
      {tab === "palestra" && <CoachPalestra allowedCats={allowedCats} />}
      {tab === "platform" && <Platform allowedCats={allowedCats} />}
      {tab === "goalies" && <Roster userId={userId} allowedCats={allowedCats} />}
      {tab === "gruppi" && <Gruppi userId={userId} allowedCats={allowedCats} />}
      {tab === "staff" && isHead && <StaffCoach userId={userId} />}
      {tab === "pres" && <Presenze userId={userId} allowedCats={allowedCats} />}
      {tab === "abs" && <Assenze userId={userId} allowedCats={allowedCats} />}
      {tab === "partite" && <Partite userId={userId} allowedCats={allowedCats} />}
      {tab === "myprog" && <MyProgram allowedCats={allowedCats} />}
      {tab === "risorse" && <RisorseCoach userId={userId} />}
      {tab === "profilo" && <ProfiloCoach userId={userId} userEmail={userEmail} />}
      {tab === "stagione" && <Season userId={userId} allowedCats={allowedCats} />}
    </div>
  );
}
