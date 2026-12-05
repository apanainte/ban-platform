import { isActiveMember, type MembershipStatus } from "./membership";

export const consentVersion = "2026-12";

export const consentStatement =
  "I agree that BAN keeps my name, email, WhatsApp number, local groups, LinkedIn profile and BEST Private Area link so an admin can review my membership application. Admins of BAN can see this. The platform does not fetch my LinkedIn or Private Area profile.";

export const applicationReceivedText =
  "Thank you, an admin will review your application.";

export const signInMessage = "If this email can sign in, a link is on its way.";

export type KnownPlace = {
  applicationStatus: "applied" | "accepted" | "rejected" | null;
  membershipStatus: Extract<MembershipStatus, "member" | "suspended" | "cancelled"> | null;
  membershipEnd: Date | null;
};

export function acceptedEmailBody(siteUrl: string | null): string {
  const link = websiteLink(siteUrl);
  return `Congratulations. Your application was accepted. One step is left to become a member: the payment. Continue on the website: ${link}`;
}

export function rejectedEmailBody(): string {
  return "Thank you for your application to the BEST Alumni Network. We are not able to accept it.";
}

export function alreadyAppliedEmailBody(place: KnownPlace, siteUrl: string | null, now: Date): string {
  const link = websiteLink(siteUrl);

  if (place.membershipStatus === "member") {
    const end = place.membershipEnd;
    if (end && isActiveMember("member", end, now)) {
      return `You are a member until ${formatDate(end)}.`;
    }
    const ended = end ? ` on ${formatDate(end)}` : "";
    return `Your membership ended${ended}. You can renew on the website: ${link}`;
  }

  if (place.membershipStatus === "suspended") {
    return "Your membership is suspended.";
  }

  if (place.membershipStatus === "cancelled") {
    return "Your account is cancelled.";
  }

  if (place.applicationStatus === "applied") {
    return "Your application is under review.";
  }

  if (place.applicationStatus === "accepted") {
    return `Your application was accepted. One step is left to become a member: the payment. Continue on the website: ${link}`;
  }

  if (place.applicationStatus === "rejected") {
    return "Your application was not accepted.";
  }

  return "We already have this email address. An admin can tell you where things stand.";
}

function websiteLink(siteUrl: string | null): string {
  if (!siteUrl) {
    return "the website";
  }
  return `${siteUrl.replace(/\/$/, "")}/`;
}

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(value);
}
