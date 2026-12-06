import { isActiveMember } from "./membership";

// One place for "where this person stands". already_applied and the pages
// after sign-in both use it. Active means isActiveMember, the same rule as
// public.is_active_member. Membership status comes before application status.

export type KnownPlace = {
  applicationStatus: "applied" | "accepted" | "rejected" | null;
  membershipStatus: "member" | "suspended" | "cancelled" | null;
  membershipEnd: Date | null;
};

export type GateState =
  | "applied"
  | "rejected"
  | "accepted"
  | "active"
  | "expired"
  | "suspended"
  | "cancelled";

export type PersonView = {
  state: GateState;
  endsAt: Date | null;
};

export function personState(place: KnownPlace, now: Date): PersonView {
  if (place.membershipStatus === "suspended") {
    return { state: "suspended", endsAt: place.membershipEnd };
  }
  if (place.membershipStatus === "cancelled") {
    return { state: "cancelled", endsAt: place.membershipEnd };
  }
  if (place.membershipStatus === "member" && place.membershipEnd) {
    if (isActiveMember("member", place.membershipEnd, now)) {
      return { state: "active", endsAt: place.membershipEnd };
    }
    return { state: "expired", endsAt: place.membershipEnd };
  }
  if (place.applicationStatus === "accepted") {
    return { state: "accepted", endsAt: null };
  }
  if (place.applicationStatus === "rejected") {
    return { state: "rejected", endsAt: null };
  }
  return { state: "applied", endsAt: null };
}

// A sign-in link goes to any known person except a cancelled one.
export function mayReceiveSignInLink(
  membershipStatus: KnownPlace["membershipStatus"],
): boolean {
  return membershipStatus !== "cancelled";
}

export function pageFor(view: Pick<PersonView, "state">): string {
  switch (view.state) {
    case "active":
      return "/members";
    case "accepted":
      return "/pay";
    case "expired":
      return "/renew";
    default:
      return "/status";
  }
}
