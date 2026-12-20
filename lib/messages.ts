import { personState, type KnownPlace } from "./person-state";
import { requireSiteUrl } from "./site";

export type { KnownPlace };

export const consentVersion = "2026-12-18";

// R27: the reasons for location and birthday are still to be confirmed by the board.
export const consentStatement =
  "I agree that BAN keeps my name, email, WhatsApp number, local groups and my other answers on this form (LinkedIn profile, BEST Private Area link, how I am connected to BEST, comments) so an admin can review my membership application. BAN also keeps my city and country, so members can find BAN members near them, and my birthday (day and month, no year), to send me a birthday greeting. Admins of BAN can see this. The platform does not fetch my LinkedIn or Private Area profile.";

// R28: the box an admin ticks on Add member.
export const addMemberConsentStatement = "I have this person's written consent to add them.";
export const addMemberConsentVersion = "2026-12-18";

export const statutesUrl = "https://www.bestalumni.net/about-us";

// The second box on the form, as on the old Google Form: the statutes and the fee.
export const membershipAgreement =
  "I apply to become a member of BEST Alumni Network and agree to its Statutes and Internal Regulations. If my application is accepted, I pay the yearly membership fee of €10. My membership starts when the payment is received.";

// What the consents row stores: both boxes, as the applicant saw them.
export const storedConsent = `${consentStatement}\n\n${membershipAgreement} (${statutesUrl})`;

// The page after applying (R2). The outbox email is the longer text in docs/emails.md.
export const applicationReceivedText =
  "Thank you, an admin will review your application.";

export const signInMessage = "If this email can sign in, a link is on its way.";

// docs/emails.md. The address the old Google Form gives.
export const contactEmail = "contactus@bestalumni.net";

const signOff = "Hugs and see you soon!\nYour lovely Board of BEST Alumni Network";

const rejectedClosing = "Kind regards,\nThe Board of BEST Alumni Network";

export type EmailMessage = {
  subject: string;
  body: string;
};

export function signInLink(): string {
  return `${requireSiteUrl()}/sign-in`;
}

// The magic link is the confirm URL, not the sign-in page. Wording follows
// the other emails.
// R45: the link and the code are one sign-in; whichever is used first
// signs in, and the other then no longer works.
export function signInLinkEmail(name: string, magicLink: string, code: string): EmailMessage {
  return {
    subject: "BEST Alumni Network - Your sign-in link",
    body: withSignOff([
      `Dear ${name},`,
      "Use this link to sign in. It can be used once, and then it expires.",
      magicLink,
      `Or type this code on the sign-in page: ${code}`,
      "The link and the code work once, whichever you use first.",
      "If you did not ask for this link, you can ignore this email.",
    ]),
  };
}

export const signInCodeError = "That code is not right or has expired.";

// R33. Sent straight by SMTP, like a sign-in link (ADR-018).
export function addEmailEmail(name: string, link: string): EmailMessage {
  return {
    subject: "BEST Alumni Network - Confirm your new email",
    body: withSignOff([
      `Dear ${name},`,
      "You asked to add this address to your BEST Alumni Network account. Open this link within 24 hours to add it. It can be used once.",
      link,
      "If you did not ask for this, you can ignore this email. The address is not added.",
    ]),
  };
}

// The same answer whether or not the address is free, so the page never
// says that an address belongs to someone else.
export const addEmailRequestedMessage =
  "If this address can be added, we sent a link to it. Open the link within 24 hours to add the address.";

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

export function alreadyAppliedEmail(name: string, place: KnownPlace, now: Date): EmailMessage {
  return {
    subject: "BEST Alumni Network - Where your membership stands",
    body: withSignOff([
      `Dear ${name},`,
      "Someone, probably you, just sent the BAN application form with this email address. We already know this address, so we did not create a new application. Here is where things stand:",
      alreadyAppliedParagraph(place, now),
      "If you did not send the form, you can ignore this email.",
    ]),
  };
}

export function acceptedEmail(name: string): EmailMessage {
  return {
    subject: "BEST Alumni Network - You're in! One step left",
    body: withSignOff([
      `Dear ${name},`,
      "Great news: your application to the BEST Alumni Network was accepted!",
      `One step is left to become a member: the yearly fee of €10. Sign in with this email address and you will find the payment page: ${signInLink()}`,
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

export function welcomeEmail(name: string, endDate: Date): EmailMessage {
  return {
    subject: "BEST Alumni Network - Welcome to BAN!",
    body: withSignOff([
      `Dear ${name},`,
      "Welcome to BAN, we are thrilled to have you with us!",
      "BAN is your place to connect with like-minded people, be inspired, and learn cool things for your grown-up life and your career :)",
      [
        "As a member you can:",
        "- take part in online events: webinars, trainings and eCAMP discussions;",
        "- meet other alumni at live meetings;",
        "- become a mentor or find one;",
        "- support BESTies and BEST as an organisation;",
        "- vote at the General Assembly.",
      ].join("\n"),
      `Your membership is valid until ${formatUtcDate(endDate)}.`,
      [
        "Your first steps:",
        `1. Sign in to the members area with this email address: ${signInLink()}. No password is needed: we send you a link.`,
        "2. Choose your mailing lists in the members area.",
        "3. Join the BAN WhatsApp community: the link is in the members area.",
      ].join("\n"),
      `Any questions? Write to ${contactEmail}.`,
    ]),
  };
}

export function renewedEmail(name: string, endDate: Date): EmailMessage {
  return {
    subject: "BEST Alumni Network - Thank you! Your membership is renewed",
    body: withSignOff([
      `Dear ${name},`,
      `We received your payment: your BAN membership is renewed until ${formatUtcDate(endDate)}.`,
      "Thank you for staying with us :)",
      `How are you doing? We'd love to hear from you: are you happy with the events and projects, and is there something you would like BAN to do? Write to ${contactEmail}.`,
      `Your mailing lists and the WhatsApp community stay as they are. Members area: ${signInLink()}`,
    ]),
  };
}

export function membershipEndedEmail(name: string, endDate: Date): EmailMessage {
  return {
    subject: "BEST Alumni Network - Your membership has ended",
    body: withSignOff([
      `Dear ${name},`,
      `Your BAN membership ended on ${formatUtcDate(endDate)}. We are sad to see you go!`,
      "Your access to the members area has ended, and an admin will remove you from the members' mailing lists and the WhatsApp community.",
      `You can come back anytime, with no need to apply again. Sign in to renew: ${signInLink()}`,
      "If you have already renewed, you can ignore this email.",
      "See you somewhere in Europe!",
    ]),
  };
}

function alreadyAppliedParagraph(place: KnownPlace, now: Date): string {
  const view = personState(place, now);
  if (view.state === "active" && view.endsAt) {
    return `You are a member until ${formatUtcDate(view.endsAt)}. Sign in to the members area: ${signInLink()}`;
  }
  if (view.state === "expired" && view.endsAt) {
    return `Your membership ended on ${formatUtcDate(view.endsAt)}. You can renew it anytime, with no need to apply again. Sign in to renew: ${signInLink()}`;
  }
  if (view.state === "suspended" || view.state === "cancelled") {
    return `For questions about your membership, write to ${contactEmail}.`;
  }
  if (view.state === "accepted") {
    return `Your application was accepted! One step is left to become a member: the yearly fee of €10. Sign in to pay: ${signInLink()}`;
  }
  if (view.state === "rejected") {
    return `We already reviewed your application and were not able to accept it. If you think we got something wrong, write to ${contactEmail}.`;
  }
  return "Your application is still under review. We will write to you as soon as there is a decision.";
}

function withSignOff(paragraphs: string[]): string {
  return `${paragraphs.join("\n\n")}\n\n${signOff}`;
}

export function formatUtcDate(value: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(value);
}

// The admin pages show a moment as "7 Dec 2026, 20:58", in UTC.
export function formatUtcDateTime(value: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(value);
}
