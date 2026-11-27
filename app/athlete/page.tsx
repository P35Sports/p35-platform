import { createClient } from "@/lib/supabase/server";

export default async function AthleteHome() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="center">
      <div className="stub">
        <div className="brand">
          P<span>35</span> — AREA ATLETA
        </div>
        <h1 style={{ marginTop: 16 }}>Ciao!</h1>
        <p>
          Scheletro Fase 0. Qui andranno Oggi (il programma della giornata),
          il diario e le tue statistiche. Sei loggato come{" "}
          <strong>{user?.email}</strong>.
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
