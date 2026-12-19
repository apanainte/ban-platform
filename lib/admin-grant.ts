import type { SupabaseClient } from "@supabase/supabase-js";

// The recovery command (R42): makes an existing person an admin. Runs with
// the secret key, so only someone with database access can use it.

export type GrantResult = "granted" | "already_admin" | "unknown_email" | "cancelled" | "suspended";

const results: readonly GrantResult[] = [
  "granted",
  "already_admin",
  "unknown_email",
  "cancelled",
  "suspended",
];

export function normaliseGrantEmail(value: string | undefined): string | null {
  const email = (value ?? "").trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+$/.test(email) ? email : null;
}

// The address is the operator's own input, so it may be echoed back.
export function grantMessage(result: GrantResult, email: string): string {
  switch (result) {
    case "granted":
      return `${email} is now an admin. They sign in with this email.`;
    case "already_admin":
      return `${email} is already an admin. Nothing changed.`;
    case "unknown_email":
      return `No person has the email ${email}. They must apply or be imported first.`;
    case "cancelled":
      return `${email} belongs to a cancelled person, who can't sign in. Nothing changed.`;
    case "suspended":
      return `${email} belongs to a suspended person, who can't be an admin. Reactivate them first. Nothing changed.`;
  }
}

export function grantFailed(result: GrantResult): boolean {
  return result === "unknown_email" || result === "cancelled" || result === "suspended";
}

export async function grantAdmin(supabase: SupabaseClient, email: string): Promise<GrantResult> {
  const { data, error } = await supabase.rpc("grant_admin", { p_email: email });
  if (error) {
    throw new Error(`Could not grant the admin role: ${error.message}`);
  }
  if (!results.includes(data as GrantResult)) {
    throw new Error("Unexpected answer from grant_admin.");
  }
  return data as GrantResult;
}
