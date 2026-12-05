import { isActiveMember, type MembershipStatus } from "./membership";

export const consentVersion = "2026-12";

export const consentStatement =
  "I agree that BAN keeps my name, email, WhatsApp number, local groups, LinkedIn profile and BEST Private Area link so an admin can review my membership application. Admins of BAN can see this. The platform does not fetch my LinkedIn or Private Area profile.";

// The page after applying (R2). The outbox email is the longer text in docs/emails.md.
export const applicationReceivedText =
  "Thank you, an admin will review your application.";

export const signInMessage = "If this email can sign in, a link is on its way.";

// docs/emails.md. The real address and page come at go-live.
export const contactEmail = "board@example.com";
export const linkedinLink = "https://www.linkedin.com/company/example";

const signOff = "Hugs and see you soon!\nYour lovely Board of BEST Alumni Network";

const rejectedClosing = "Kind regards,\nThe Board of BEST Alumni Network";

export type EmailMessage = {
  subject: string;
  body: string;
};

export type KnownPlace = {
  applicationStatus: "applied" | "accepted" | "rejected" | null;
  membershipStatus: Extract<MembershipStatus, "member" | "suspended" | "cancelled"> | null;
  membershipEnd: Date | null;
};

export function signInLink(siteUrl: string | null): string {
  const base = (siteUrl ?? process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
  return `${base}/sign-in`;
}

export function applicationReceivedEmail(name: string): EmailMessage {
  return {
    subject: "BEST Alumni Network - We received your application",
    body: withSignOff([
      `Dear ${name},`,
      "Thank you for applying to the BEST Alumni Network!",
      "An admin will review your application soon. We look at every application by hand, so it can take a few days. We will write to you as soon as there is a decision.",
      `Any questions? Write to ${contactEmail}.`,
    ]),
  };
}

export function alreadyAppliedEmail(
  name: string,
  place: KnownPlace,
  siteUrl: string | null,
  now: Date,
): EmailMessage {
  return {
    subject: "BEST Alumni Network - Where your membership stands",
    body: withSignOff([
      `Dear ${name},`,
      "Someone, probably you, just sent the BAN application form with this email address. We already know this address, so we did not create a new application. Here is where things stand:",
      alreadyAppliedParagraph(place, signInLink(siteUrl), now),
      "If you did not send the form, you can ignore this email.",
    ]),
  };
}

export function acceptedEmail(name: string, siteUrl: string | null): EmailMessage {
  return {
    subject: "BEST Alumni Network - You're in! One step left",
    body: withSignOff([
      `Dear ${name},`,
      "Great news: your application to the BEST Alumni Network was accepted!",
      `One step is left to become a member: the yearly fee of €10. Sign in with this email address and you will find the payment page: ${signInLink(siteUrl)}`,
      "No password is needed: we send you a sign-in link by email.",
      "As soon as the payment goes through, you are a member, and we will send you everything you need to get started.",
    ]),
  };
}

export function rejectedEmail(name: string): EmailMessage {
  return {
    subject: "BEST Alumni Network - About your application",
    body: [
      `Dear ${name},`,
      "Thank you for your interest in the BEST Alumni Network.",
      "We reviewed your application, and we are not able to accept it. BAN membership is for BEST alumni and for people closely connected to BEST.",
      `If you think we got something wrong, for example because you were active in a BEST local group, write to ${contactEmail} and tell us more.`,
      rejectedClosing,
    ].join("\n\n"),
  };
}

function alreadyAppliedParagraph(place: KnownPlace, link: string, now: Date): string {
  if (place.membershipStatus === "member" && place.membershipEnd) {
    if (isActiveMember("member", place.membershipEnd, now)) {
      return `You are a member until ${formatDate(place.membershipEnd)}. Sign in to the members area: ${link}`;
    }
    return `Your membership ended on ${formatDate(place.membershipEnd)}. You can renew it anytime, with no need to apply again. Sign in to renew: ${link}`;
  }

  if (place.membershipStatus === "suspended" || place.membershipStatus === "cancelled") {
    return `For questions about your membership, write to ${contactEmail}.`;
  }

  if (place.applicationStatus === "accepted") {
    return `Your application was accepted! One step is left to become a member: the yearly fee of €10. Sign in to pay: ${link}`;
  }

  if (place.applicationStatus === "rejected") {
    return `We already reviewed your application and were not able to accept it. If you think we got something wrong, write to ${contactEmail}.`;
  }

  return "Your application is still under review. We will write to you as soon as there is a decision.";
}

function withSignOff(paragraphs: string[]): string {
  return `${paragraphs.join("\n\n")}\n\n${signOff}`;
}

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(value);
}
