import type { SupabaseClient, User } from "@supabase/supabase-js";
import { normaliseEmail } from "./application";
import { createSupabaseClient } from "./supabase";

type PersonAuth = {
  id: string;
  user_id: string | null;
};

// The page always says the same thing. This returns whether a message was
// actually handed to the local mail catcher.
export async function requestSignInLink(
  secret: SupabaseClient,
  rawEmail: string,
): Promise<{ sent: boolean }> {
  const email = normaliseEmail(rawEmail);
  if (!email) {
    return { sent: false };
  }

  const person = await findAdmin(secret, email);
  if (!person) {
    return { sent: false };
  }

  await ensureAuthUser(secret, person, email);

  const publicClient = createSupabaseClient();
  const { error } = await publicClient.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
    },
  });

  if (error) {
    throw error;
  }

  return { sent: true };
}

async function findAdmin(secret: SupabaseClient, email: string): Promise<PersonAuth | null> {
  const { data: emailRow, error } = await secret
    .from("emails")
    .select("person_id")
    .eq("address", email)
    .maybeSingle();

  if (error) {
    throw error;
  }
  if (!emailRow) {
    return null;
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
    return null;
  }

  const { data: person, error: personError } = await secret
    .from("people")
    .select("id, user_id")
    .eq("id", emailRow.person_id)
    .single();

  if (personError) {
    throw personError;
  }

  return person as PersonAuth;
}

async function ensureAuthUser(
  secret: SupabaseClient,
  person: PersonAuth,
  email: string,
): Promise<void> {
  if (person.user_id) {
    const existing = await secret.auth.admin.getUserById(person.user_id);
    if (!existing.error && existing.data.user?.email?.toLowerCase() === email) {
      return;
    }
    if (!existing.error && existing.data.user) {
      await createAuthUser(secret, email);
      return;
    }
  }

  const created = await createAuthUser(secret, email, person.user_id);
  if (!person.user_id && created?.id) {
    const { error } = await secret
      .from("people")
      .update({ user_id: created.id })
      .eq("id", person.id);
    if (error) {
      throw error;
    }
  }
}

async function createAuthUser(
  secret: SupabaseClient,
  email: string,
  id: string | null = null,
): Promise<User | null> {
  const attributes = {
    email,
    email_confirm: true,
    ...(id ? { id } : {}),
  };
  const created = await secret.auth.admin.createUser(attributes);
  if (!created.error) {
    return created.data.user;
  }
  if (alreadyRegistered(created.error.message) && id) {
    const again = await secret.auth.admin.createUser({
      email,
      email_confirm: true,
    });
    if (!again.error) {
      return again.data.user;
    }
    if (alreadyRegistered(again.error.message)) {
      return null;
    }
    throw again.error;
  }
  if (alreadyRegistered(created.error.message)) {
    return null;
  }
  throw created.error;
}

function alreadyRegistered(message: string): boolean {
  return /already.+registered|already exists|email_exists/i.test(message);
}
