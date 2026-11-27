import { createClient } from "@/lib/supabase/server";
import { Wordmark } from "@/app/components/Wordmark";

export default async function AthleteHome() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="wrap">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          margin: "16px 0 18px",
        }}
      >
        <Wordmark section="JOURNAL" />
        <div style={{ flex: 1 }} />
        <form action="/auth/signout" method="post">
          <button className="btn ghost sm" type="submit">
            Esci
          </button>
        </form>
      </div>

      <div className="card">
        <h2>Ciao!</h2>
        <p className="muted">
          Scheletro Fase 0. Qui andranno Oggi (il programma della giornata), il
          diario e le tue statistiche. Sei loggato come{" "}
          <span style={{ fontFamily: "var(--font-mono)" }}>{user?.email}</span>.
        </p>
      </div>
    </div>
  );
}
