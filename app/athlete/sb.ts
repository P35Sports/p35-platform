import { createClient } from "@/lib/supabase/client";

// Client Supabase condiviso dall'app atleta (browser).
export const sb = createClient();
