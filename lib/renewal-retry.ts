import type { SupabaseClient } from "@supabase/supabase-js";

// Stripe retries a failed renewal for about two weeks. A failure older than
// this is never shown, even if no event ever marked it stopped.
export const renewalRetryDays = 30;

// R43: whether Stripe is still retrying this person's failed yearly
// renewal. The webhook marks a failed invoice as retrying, and as stopped
// when it is paid, when the last try fails or when the subscription ends.
export async function renewalIsRetrying(
  client: SupabaseClient,
  personId: string,
  now = new Date(),
): Promise<boolean> {
  const since = new Date(now.getTime() - renewalRetryDays * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await client
    .from("renewal_retries")
    .select("invoice_id")
    .eq("person_id", personId)
    .is("stopped_at", null)
    .gt("failed_at", since)
    .limit(1);
  if (error) {
    throw error;
  }
  return (data ?? []).length > 0;
}
