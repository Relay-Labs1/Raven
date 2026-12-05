import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

// No user accounts: the app never signs in, so skip session storage entirely.
// Placeholder values keep the client constructible; main.tsx shows a setup
// screen instead of the app until real values are provided.
export const supabase = createClient(SUPABASE_URL || "http://localhost", SUPABASE_ANON_KEY || "missing", {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
