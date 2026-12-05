import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// The secret key bypasses row-level security. Only trusted server code
// may call this. It is never read from a NEXT_PUBLIC_ variable.
export function createSecretClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!url || !secretKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY");
  }

  return createClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
