import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Fallback server-side: il middleware instrada gia' la root per ruolo,
// questa pagina copre il caso in cui venga raggiunta direttamente.
export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role === "coach") redirect("/coach");
  if (profile?.role === "athlete") redirect("/athlete");
  redirect("/login");
}
