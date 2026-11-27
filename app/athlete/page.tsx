import { createClient } from "@/lib/supabase/server";
import { AthleteApp } from "./AthleteApp";

export default async function AthletePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return <AthleteApp userId={user?.id ?? ""} userEmail={user?.email ?? ""} />;
}
