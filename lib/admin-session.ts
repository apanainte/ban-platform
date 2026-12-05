import type { SupabaseClient } from "@supabase/supabase-js";

export type AdminSession =
  | { ok: true; personId: string; userId: string; email: string }
  | { ok: false; reason: "signed-out" | "not-admin" };

type PersonRow = {
  id: string;
  user_id: string | null;
};

// Every admin page and action calls this. The role is read from the
// database for this request. Nothing in the JWT is treated as the role.
export async function readAdmin(
  userClient: SupabaseClient,
  secret: SupabaseClient,
): Promise<AdminSession> {
  const { data, error } = await userClient.auth.getUser();
  const user = data.user;
  const email = user?.email?.trim().toLowerCase();

  if (error || !user || !email) {
    return { ok: false, reason: "signed-out" };
  }

  const linked = await linkAdmin(secret, user.id, email);
  if (!linked) {
    return { ok: false, reason: "not-admin" };
  }

  const { data: isAdmin, error: adminError } = await userClient.rpc("is_admin");
  if (adminError || isAdmin !== true) {
    return { ok: false, reason: "not-admin" };
  }

  const { data: person, error: personError } = await userClient
    .from("people")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (personError || !person) {
    return { ok: false, reason: "not-admin" };
  }

  return { ok: true, personId: person.id, userId: user.id, email };
}

async function linkAdmin(
  secret: SupabaseClient,
  userId: string,
  email: string,
): Promise<boolean> {
  const { data: emailRow, error: emailError } = await secret
    .from("emails")
    .select("person_id")
    .eq("address", email)
    .maybeSingle();

  if (emailError) {
    throw emailError;
  }
  if (!emailRow) {
    return false;
  }

  const { data: role, error: roleError } = await secret
    .from("roles")
    .select("role")
    .eq("person_id", emailRow.person_id)
    .eq("role", "admin")
    .maybeSingle();

  if (roleError) {
    throw roleError;
  }
  if (!role) {
    return false;
  }

  const { data: person, error: personError } = await secret
    .from("people")
    .select("id, user_id")
    .eq("id", emailRow.person_id)
    .single();

  if (personError) {
    throw personError;
  }

  const row = person as PersonRow;
  if (row.user_id === userId) {
    return true;
  }

  const { error: updateError } = await secret
    .from("people")
    .update({ user_id: userId })
    .eq("id", row.id);

  if (updateError) {
    throw updateError;
  }

  return true;
}
