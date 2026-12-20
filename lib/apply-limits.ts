import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

// R47, ADR-029: limits on the application form. The spam trap is in
// spam-trap.ts, which the form in the browser also reads.

// The address the request came from. On Vercel, x-real-ip is set by Vercel
// itself. Elsewhere (Cloud Run, a local server) the last x-forwarded-for
// entry is the one added by the host in front of the app; earlier entries
// can be typed by anyone. With neither, every request shares one key, so
// only the overall limit applies.
export function clientAddress(headers: Headers, onVercel: boolean): string {
  if (onVercel) {
    const realIp = headers.get("x-real-ip")?.trim();
    if (realIp) {
      return realIp;
    }
  }
  const forwarded = headers.get("x-forwarded-for");
  const last = forwarded?.split(",").at(-1)?.trim();
  return last || "unknown";
}

// Only a hash is stored, and only for a day.
export function clientHash(address: string): string {
  return createHash("sha256").update(`ban-apply:${address}`).digest("hex");
}

// At most 5 sent forms an hour from one address, 50 an hour in all and
// 150 a day in all.
// The try is counted before the form is saved.
export async function reserveApplyTry(
  secret: SupabaseClient,
  address: string,
  now = new Date(),
): Promise<boolean> {
  const { data, error } = await secret.rpc("reserve_apply_try", {
    p_client_hash: clientHash(address),
    p_at: now.toISOString(),
  });
  if (error) {
    throw error;
  }
  return data === true;
}

export const applyTooManyError =
  "Too many applications were sent recently. Please try again later.";
