import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Shared by the M4 database tests. They run against the local stack only.
const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const cli = join(repoRoot, "node_modules", ".bin", "supabase");

export function loadLocalEnv(): void {
  if (process.env.SUPABASE_SECRET_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return;
  }
  for (const line of readFileSync(join(repoRoot, ".env.local"), "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) {
      continue;
    }
    const [name, ...rest] = trimmed.split("=");
    if (name && process.env[name] === undefined) {
      process.env[name] = rest.join("=");
    }
  }
}

// db query runs one command, so the statements go in one do block.
export function execute(sql: string): void {
  const file = join(mkdtempSync(join(tmpdir(), "ban-db-test-")), "query.sql");
  writeFileSync(file, `do $test$ begin ${sql} end $test$;`);
  execFileSync(cli, ["--log-level", "error", "db", "query", "-f", file], {
    cwd: repoRoot,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function client(key: string | undefined): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !key) {
    throw new Error("Missing local Supabase URL or key");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const secretClient = () => client(process.env.SUPABASE_SECRET_KEY);
export const anonClient = () => client(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

// Signs in through a real magic-link token and links the auth user, as the
// sign-in page does. Returns the session and its auth user id.
export async function signIn(
  secret: SupabaseClient,
  email: string,
  personId: string,
): Promise<{ session: SupabaseClient; userId: string }> {
  const created = await secret.auth.admin.createUser({ email, email_confirm: true });
  if (created.error) {
    throw created.error;
  }
  const { data: link, error } = await secret.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !link.properties?.hashed_token) {
    throw error ?? new Error(`no link for ${email}`);
  }
  const session = anonClient();
  const verified = await session.auth.verifyOtp({
    token_hash: link.properties.hashed_token,
    type: link.properties.verification_type,
  });
  if (verified.error || !verified.data.user) {
    throw verified.error ?? new Error("no user");
  }
  const linked = await secret.rpc("link_auth_user", {
    p_person_id: personId,
    p_user_id: verified.data.user.id,
  });
  if (linked.error) {
    throw linked.error;
  }
  return { session, userId: verified.data.user.id };
}
