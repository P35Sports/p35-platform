import { createClient } from "@/lib/supabase/server";
import { CoachApp } from "./CoachApp";

export default async function CoachPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return <CoachApp userId={user?.id ?? ""} userEmail={user?.email ?? ""} />;
}
