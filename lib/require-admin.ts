import { redirect } from "next/navigation";
import { readAdmin, type AdminSession } from "./admin-session";
import { createSecretClient } from "./supabase-secret";
import { createSupabaseServerClient } from "./supabase-server";

export async function requireAdminPage(): Promise<Extract<AdminSession, { ok: true }>> {
  const session = await readAdmin(await createSupabaseServerClient(), createSecretClient());
  if (!session.ok) {
    redirect(session.reason === "signed-out" ? "/sign-in" : "/admin/denied");
  }
  return session;
}
