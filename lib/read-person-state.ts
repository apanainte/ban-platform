import type { SupabaseClient } from "@supabase/supabase-js";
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
  const email = user?.email?.trim().toLowerCase();
  if (error || !user || !email) {
    return { signedIn: false };
  }

  const { data: emailRow, error: emailError } = await secret
    .from("emails")
    .select("person_id")
    .eq("address", email)
    .maybeSingle();

  if (emailError) {
    throw emailError;
  }
  if (!emailRow) {
    return { signedIn: false };
  }

  const { error: linkError } = await secret.rpc("link_auth_user", {
    p_person_id: emailRow.person_id,
    p_user_id: user.id,
  });
  if (linkError) {
    throw linkError;
  }

  const [{ data: person, error: personError }, membershipResult, applicationResult, adminResult] =
    await Promise.all([
      secret.from("people").select("full_name").eq("id", emailRow.person_id).single(),
      secret
        .from("memberships")
        .select("status, ends_at")
        .eq("person_id", emailRow.person_id)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      secret
        .from("applications")
        .select("status")
        .eq("person_id", emailRow.person_id)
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
    personId: emailRow.person_id,
    fullName: person.full_name,
    email,
    isAdmin: adminResult.data === true,
    state: view.state,
    endsAt: view.endsAt,
  };
}
