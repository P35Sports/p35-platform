import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

type CookieToSet = { name: string; value: string; options: CookieOptions };

/**
 * Rinfresca la sessione Supabase e instrada l'utente in base al ruolo.
 *
 * FONTE DEL RUOLO: tabella `profiles` (profiles.id = auth.uid()), colonna `role`
 * con valori "coach" | "athlete". Verificato sullo schema: `person_roles` NON
 * e' la fonte del ruolo di login (contiene solo il catalogo atleti).
 *
 * Questo instradamento e' solo UX. La barriera di sicurezza reale resta l'RLS
 * lato database: anche aggirando il redirect, un atleta non legge i dati altrui.
 */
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
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    const role = profile?.role ?? null;
    const home =
      role === "coach" ? "/coach" : role === "athlete" ? "/athlete" : "/login";

    // Root -> smistamento per ruolo
    if (path === "/") {
      const url = request.nextUrl.clone();
      url.pathname = home;
      return NextResponse.redirect(url);
    }

    // Area coach accessibile solo ai coach
    if (path.startsWith("/coach") && role !== "coach") {
      const url = request.nextUrl.clone();
      url.pathname = home;
      return NextResponse.redirect(url);
    }

    // Area atleta accessibile solo agli atleti
    if (path.startsWith("/athlete") && role !== "athlete") {
      const url = request.nextUrl.clone();
      url.pathname = home;
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}
