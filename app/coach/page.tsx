import { createClient } from "@/lib/supabase/server";

export default async function CoachHome() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="center">
      <div className="stub">
        <div className="brand">
          P<span>35</span> — AREA COACH
        </div>
        <h1 style={{ marginTop: 16 }}>Benvenuto, coach</h1>
        <p>
          Scheletro Fase 0. Qui andranno Planner, Analytics, Shot Mapper e Scout.
          Sei loggato come <strong>{user?.email}</strong>.
        </p>
        <form action="/auth/signout" method="post">
          <button className="signout" type="submit">
            Esci
          </button>
        </form>
      </div>
    </main>
  );
}
