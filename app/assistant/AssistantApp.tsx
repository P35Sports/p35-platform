"use client";

/* ============================================================
   App ASSISTENTE (ruolo assistant_coach) — accesso ridotto.
   Vede solo gli allenamenti GHIACCIO del club, inserisce i
   propri orari di lavoro/disponibilità e valuta i portieri
   delle sue sessioni. Nessun accesso a calendario completo,
   carichi, note interne o gestione.
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Wordmark } from "@/app/components/Wordmark";
import { sb } from "./sb";
import { IceTrainings } from "./IceTrainings";
import { MyAvailability } from "./MyAvailability";
import { Evaluations } from "./Evaluations";

type Row = any;

const TABS = [
  { v: "ice", label: "Allenamenti ghiaccio" },
  { v: "orari", label: "I miei orari" },
  { v: "valut", label: "Valutazioni" },
];

export function AssistantApp({ userId, userEmail }: { userId: string; userEmail: string }) {
  const [tab, setTab] = useState("ice");
  const [club, setClub] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data } = await sb
      .from("club_members")
      .select("club_id, display_name, role")
      .eq("user_id", userId)
      .eq("role", "assistant_coach")
      .maybeSingle();
    setClub(data || null);
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  async function signOut() {
    await sb.auth.signOut();
    window.location.href = "/login";
  }

  return (
    <div className="coach-shell">
      <div className="coach-head">
        <Wordmark section="ASSISTANT" />
        <div className="coach-tabs">
          {TABS.map((t) => (
            <button key={t.v} className={"coach-tab" + (tab === t.v ? " active" : "")} onClick={() => setTab(t.v)}>
              {t.label}
            </button>
          ))}
        </div>
        <div style={{ flex: 1 }} />
        <span className="muted" style={{ fontSize: 12, fontFamily: "var(--font-mono)" }}>
          {club?.display_name || userEmail}
        </span>
        <button className="btn ghost sm" onClick={signOut}>Esci</button>
      </div>

      {loading ? (
        <section className="card muted">Caricamento…</section>
      ) : !club?.club_id ? (
        <section className="card">
          <p>Il tuo account assistente non è ancora collegato a un club. Contatta l&apos;allenatore responsabile.</p>
        </section>
      ) : (
        <>
          {tab === "ice" && <IceTrainings clubId={club.club_id} />}
          {tab === "orari" && <MyAvailability userId={userId} clubId={club.club_id} />}
          {tab === "valut" && <Evaluations userId={userId} clubId={club.club_id} />}
        </>
      )}
    </div>
  );
}
