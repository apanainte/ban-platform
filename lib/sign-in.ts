import type { SupabaseClient } from "@supabase/supabase-js";
import { normaliseEmail } from "./application";
import { mayReceiveSignInLink, type KnownPlace } from "./person-state";
import { createSupabaseClient } from "./supabase";

type PersonAuth = {
  id: string;
  membershipStatus: KnownPlace["membershipStatus"];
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

  const person = await findPerson(secret, email);
  if (!person || !mayReceiveSignInLink(person.membershipStatus)) {
    return { sent: false };
  }

  const userId = await ensureAuthUser(secret, email);
  await linkAuthUser(secret, person.id, userId);

  const publicClient = createSupabaseClient();
  let { error } = await publicClient.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
    },
  });
  // Creating the auth user can count as a mail, and the local limit is one
  // second. A second try after that second is the same link request.
  if (error && /only request this after/i.test(error.message)) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const again = await publicClient.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
      },
    });
    error = again.error;
  }

  if (error) {
    throw error;
  }

  return { sent: true };
}

async function findPerson(secret: SupabaseClient, email: string): Promise<PersonAuth | null> {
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

  const { data: membership, error: membershipError } = await secret
    .from("memberships")
    .select("status")
    .eq("person_id", emailRow.person_id)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (membershipError) {
    throw membershipError;
  }

  const status = membership?.status;
  return {
    id: emailRow.person_id,
    membershipStatus:
      status === "member" || status === "suspended" || status === "cancelled" ? status : null,
  };
}

async function ensureAuthUser(secret: SupabaseClient, email: string): Promise<string> {
  const created = await secret.auth.admin.createUser({
    email,
    email_confirm: true,
  });
  if (!created.error && created.data.user?.id) {
    return created.data.user.id;
  }
  if (created.error && alreadyRegistered(created.error.message)) {
    const existing = await secret.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    if (existing.data.user?.id) {
      return existing.data.user.id;
    }
    throw existing.error ?? new Error("auth user missing");
  }
  throw created.error ?? new Error("auth user missing");
}

async function linkAuthUser(
  secret: SupabaseClient,
  personId: string,
  userId: string,
): Promise<void> {
  const { error } = await secret.rpc("link_auth_user", {
    p_person_id: personId,
    p_user_id: userId,
  });
  if (error) {
    throw error;
  }
}

function alreadyRegistered(message: string): boolean {
  return /already.+registered|already exists|email_exists/i.test(message);
}
