import type { SupabaseClient } from "@supabase/supabase-js";
import { readPersonState } from "./read-person-state";

export type AdminSession =
  | { ok: true; personId: string; userId: string; email: string }
  | { ok: false; reason: "signed-out" | "not-admin" };

// Every admin page and action calls this. The role is read from the
// database for this request. Nothing in the JWT is treated as the role.
export async function readAdmin(
  userClient: SupabaseClient,
  secret: SupabaseClient,
): Promise<AdminSession> {
  const session = await readPersonState(userClient, secret);
  if (!session.signedIn) {
    return { ok: false, reason: "signed-out" };
  }
  if (!session.isAdmin) {
    return { ok: false, reason: "not-admin" };
  }
  return {
    ok: true,
    personId: session.personId,
    userId: session.userId,
    email: session.email,
  };
}
