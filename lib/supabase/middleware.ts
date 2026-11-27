import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

type CookieToSet = { name: string; value: string; options: CookieOptions };

/**
 * Rinfresca la sessione Supabase e instrada l'utente.
 *
 * CRITERIO ATLETA vs COACH (verificato sui dati 2026-11-27):
 * NON si usa `profiles.role` — e' inaffidabile (11 su 13 account atleta erano
 * etichettati "coach"). Come nel Journal originale, un login e' di un ATLETA se
 * esiste un portiere collegato a quel login (`goalies.user_id = auth.uid()` o
 * `persons.auth_user_id = auth.uid()`). Altrimenti e' staff/coach.
 *
 * Questo instradamento e' solo UX. La barriera di sicurezza reale resta l'RLS
 * lato database: anche aggirando il redirect, un atleta non legge i dati altrui.
 *
 * TODO perf: oggi sono fino a 3 query per richiesta; in futuro sostituire con
 * una funzione DB `is_athlete()` (RPC, 1 round-trip) o un claim di sessione.
 */
async function resolveIsAthlete(
  supabase: ReturnType<typeof createServerClient>,
  userId: string
): Promise<boolean> {
  const { data: g1 } = await supabase
    .from("goalies")
    .select("id")
    .eq("user_id", userId)
    .limit(1);
  if (g1 && g1.length) return true;
  const { data: p } = await supabase
    .from("persons")
    .select("id")
    .eq("auth_user_id", userId)
    .limit(1);
  if (p && p.length) {
    const { data: g2 } = await supabase
      .from("goalies")
      .select("id")
      .eq("person_id", p[0].id)
      .limit(1);
    if (g2 && g2.length) return true;
  }
  return false;
}
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isPublic = path.startsWith("/login") || path.startsWith("/auth");

  // Non loggato e fuori dalle pagine pubbliche -> login
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user) {
    const isAthlete = await resolveIsAthlete(supabase, user.id);
    const home = isAthlete ? "/athlete" : "/coach";

    // Root -> smistamento
    if (path === "/") {
      const url = request.nextUrl.clone();
      url.pathname = home;
      return NextResponse.redirect(url);
    }

    // Area coach non accessibile agli atleti
    if (path.startsWith("/coach") && isAthlete) {
      const url = request.nextUrl.clone();
      url.pathname = "/athlete";
      return NextResponse.redirect(url);
    }

    // Area atleta non accessibile allo staff
    if (path.startsWith("/athlete") && !isAthlete) {
      const url = request.nextUrl.clone();
      url.pathname = "/coach";
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}
