import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Fallback: il middleware instrada gia' la root. Qui si usa lo stesso criterio
// (atleta = login collegato a un portiere), non profiles.role.
export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: g1 } = await supabase
    .from("goalies")
    .select("id")
    .eq("user_id", user.id)
    .limit(1);
  if (g1 && g1.length) redirect("/athlete");

  const { data: p } = await supabase
    .from("persons")
    .select("id")
    .eq("auth_user_id", user.id)
    .limit(1);
  if (p && p.length) {
    const { data: g2 } = await supabase
      .from("goalies")
      .select("id")
      .eq("person_id", p[0].id)
      .limit(1);
    if (g2 && g2.length) redirect("/athlete");
  }

  redirect("/coach");
}
