import type { SupabaseClient } from "@supabase/supabase-js";

// R43: whether Stripe is still retrying this person's failed yearly
// renewal. The webhook writes the row and removes it when the renewal is
// paid, when Stripe stops retrying or when the subscription ends.
export async function renewalIsRetrying(
  client: SupabaseClient,
  personId: string,
): Promise<boolean> {
  const { data, error } = await client
    .from("renewal_retries")
    .select("person_id")
    .eq("person_id", personId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data !== null;
}
