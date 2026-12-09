import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { authUserAlreadyExists, authUserIsGone, internalAuthEmail } from "./auth-address";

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

// Sign-in mail in the database tests goes to the local catcher, even when
// .env.local points SMTP somewhere else.
export function useLocalMailpit(): void {
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = "54325";
  process.env.SMTP_USER = "";
  process.env.SMTP_PASSWORD = "";
  process.env.EMAIL_FROM = "BAN members (test) <ban-test@example.com>";
}

export function clearSignInSends(addressLike: string): void {
  execute(`
    delete from public.sign_in_link_sends
    where email_id in (
      select id from public.emails where address like '${addressLike}'
    );
  `);
}

// Run before deleting the people, while the email ids still exist.
// Seed login ids have no Auth user and are not matched.
export function deleteSessionAuthUsersSql(personIdsSql: string): string {
  return `
    delete from auth.users
    where id in (
      select link.user_id
      from public.person_auth_users as link
      where link.email_id in (
        select id from public.emails where person_id in (${personIdsSql})
      )
    )
    or lower(email) in (
      select lower(id::text || '@users.invalid')
      from public.emails
      where person_id in (${personIdsSql})
    );
  `;
}

// Signs in through a real magic-link token for the internal Auth address
// and links that user to the email row, as the sign-in page does.
export async function signIn(
  secret: SupabaseClient,
  email: string,
  personId: string,
): Promise<{ session: SupabaseClient; userId: string }> {
  const emailId = await emailIdForSession(secret, email, personId);
  const internal = internalAuthEmail(emailId);
  await ensureAuthUser(secret, emailId, internal);
  const { data: link, error } = await secret.auth.admin.generateLink({
    type: "magiclink",
    email: internal,
  });
  if (error || !link.properties?.hashed_token) {
    throw error ?? new Error("no link");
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
    p_email_id: emailId,
  });
  if (linked.error) {
    throw linked.error;
  }
  return { session, userId: verified.data.user.id };
}

async function emailIdForSession(
  secret: SupabaseClient,
  email: string,
  personId: string,
): Promise<string> {
  const byAddress = await secret
    .from("emails")
    .select("id, person_id")
    .eq("address", email)
    .maybeSingle();
  if (byAddress.error) {
    throw byAddress.error;
  }
  if (byAddress.data) {
    if (byAddress.data.person_id !== personId) {
      throw new Error("email belongs to another person");
    }
    return byAddress.data.id;
  }
  const primary = await secret
    .from("emails")
    .select("id")
    .eq("person_id", personId)
    .eq("is_primary", true)
    .maybeSingle();
  if (primary.error) {
    throw primary.error;
  }
  if (!primary.data) {
    throw new Error("person has no email");
  }
  return primary.data.id;
}

async function ensureAuthUser(
  secret: SupabaseClient,
  emailId: string,
  internal: string,
): Promise<string> {
  const existing = await secret
    .from("person_auth_users")
    .select("user_id")
    .eq("email_id", emailId)
    .maybeSingle();
  if (existing.error) {
    throw existing.error;
  }
  if (existing.data?.user_id) {
    const user = await secret.auth.admin.getUserById(existing.data.user_id);
    if (user.data.user?.id) {
      return user.data.user.id;
    }
    if (user.error && !authUserIsGone(user.error)) {
      throw user.error;
    }
    const removed = await secret.from("person_auth_users").delete().eq("user_id", existing.data.user_id);
    if (removed.error) {
      throw removed.error;
    }
  }
  const created = await secret.auth.admin.createUser({
    email: internal,
    email_confirm: true,
  });
  if (!created.error && created.data.user?.id) {
    return created.data.user.id;
  }
  if (created.error && authUserAlreadyExists(created.error.message)) {
    const again = await secret.auth.admin.generateLink({ type: "magiclink", email: internal });
    if (again.data.user?.id) {
      return again.data.user.id;
    }
  }
  throw created.error ?? new Error("auth user missing");
}
