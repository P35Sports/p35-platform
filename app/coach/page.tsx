import { createClient } from "@/lib/supabase/server";
import { Wordmark } from "@/app/components/Wordmark";

export default async function CoachHome() {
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
        <Wordmark section="COACH" />
        <div style={{ flex: 1 }} />
        <form action="/auth/signout" method="post">
          <button className="btn ghost sm" type="submit">
            Esci
          </button>
        </form>
      </div>

      <div className="card">
        <h2>Benvenuto, coach</h2>
        <p className="muted">
          Scheletro Fase 0. Qui andranno Planner, Analytics, Shot Mapper e
          Scout. Sei loggato come{" "}
          <span style={{ fontFamily: "var(--font-mono)" }}>{user?.email}</span>.
        </p>
      </div>
    </div>
  );
}
