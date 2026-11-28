import { createClient } from "@/lib/supabase/server";
import { AssistantApp } from "./AssistantApp";

export default async function AssistantPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return <AssistantApp userId={user?.id ?? ""} userEmail={user?.email ?? ""} />;
}
