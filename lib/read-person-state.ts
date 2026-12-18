import type { SupabaseClient } from "@supabase/supabase-js";
import { internalAuthEmail } from "./auth-address";
import {
  personState,
  type GateState,
  type KnownPlace,
  type PersonView,
} from "./person-state";

export type SignedInPerson = PersonView & {
  signedIn: true;
  userId: string;
  personId: string;
  firstName: string;
  fullName: string;
  email: string;
  isAdmin: boolean;
  state: GateState;
};

export type PersonSession = SignedInPerson | { signedIn: false };

// Read from the database for this request. The role and the membership
// dates are not taken from the JWT or from a cookie the browser can edit.
export async function readPersonState(
  userClient: SupabaseClient,
  secret: SupabaseClient,
  now = new Date(),
): Promise<PersonSession> {
  const { data, error } = await userClient.auth.getUser();
  const user = data.user;
  if (error || !user) {
    return { signedIn: false };
  }

  const { data: link, error: linkError } = await secret
    .from("person_auth_users")
    .select("person_id, email_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (linkError) {
    throw linkError;
  }
  if (!link?.email_id || !link.person_id) {
    return { signedIn: false };
  }
  // The Auth user address is internal. The real address is the email row.
  if (user.email?.trim().toLowerCase() !== internalAuthEmail(link.email_id)) {
    return { signedIn: false };
  }

  const { data: emailRow, error: emailError } = await secret
    .from("emails")
    .select("address")
    .eq("id", link.email_id)
    .eq("person_id", link.person_id)
    .maybeSingle();
  if (emailError) {
    throw emailError;
  }
  if (!emailRow?.address) {
    return { signedIn: false };
  }

  const personId = link.person_id;
  const email = emailRow.address;

  const [{ data: person, error: personError }, membershipResult, applicationResult, adminResult] =
    await Promise.all([
      secret.from("people").select("first_name, full_name").eq("id", personId).single(),
      secret
        .from("memberships")
        .select("status, ends_at")
        .eq("person_id", personId)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      secret
        .from("applications")
        .select("status")
        .eq("person_id", personId)
        .maybeSingle(),
      userClient.rpc("is_admin"),
    ]);

  if (personError) {
    throw personError;
  }
  if (membershipResult.error) {
    throw membershipResult.error;
  }
  if (applicationResult.error) {
    throw applicationResult.error;
  }
  if (adminResult.error) {
    throw adminResult.error;
  }

  const membershipStatus = membershipResult.data?.status;
  const applicationStatus = applicationResult.data?.status;
  const place: KnownPlace = {
    applicationStatus:
      applicationStatus === "applied" ||
      applicationStatus === "accepted" ||
      applicationStatus === "rejected"
        ? applicationStatus
        : null,
    membershipStatus:
      membershipStatus === "member" ||
      membershipStatus === "suspended" ||
      membershipStatus === "cancelled"
        ? membershipStatus
        : null,
    membershipEnd: membershipResult.data?.ends_at
      ? new Date(membershipResult.data.ends_at)
      : null,
  };
  const view = personState(place, now);

  return {
    signedIn: true,
    userId: user.id,
    personId,
    firstName: person.first_name,
    fullName: person.full_name,
    email,
    isAdmin: adminResult.data === true,
    state: view.state,
    endsAt: view.endsAt,
  };
}
