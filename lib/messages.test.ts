import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  acceptedEmail,
  addEmailEmail,
  alreadyAppliedEmail,
  applicationReceivedEmail,
  applicationReceivedText,
  contactEmail,
  formatUtcDateTime,
  membershipEndedEmail,
  rejectedEmail,
  renewedEmail,
  signInLink,
  signInLinkEmail,
  signInMessage,
  welcomeEmail,
} from "./messages";

const now = new Date("2026-12-05T12:00:00.000Z");
const site = "http://127.0.0.1:3000";
const link = "http://127.0.0.1:3000/sign-in";
const siteName = "NEXT_PUBLIC_SITE_URL";
const name = "Synthetic Applicant";
const reason = "The application did not show a link to BEST. Synthetic reason, for admins only.";
const signOff = "Hugs and see you soon!\nYour lovely Board of BEST Alumni Network";

describe("email texts", () => {
  const previousSite = process.env[siteName];

  afterEach(() => {
    if (previousSite === undefined) {
      delete process.env[siteName];
      return;
    }
    process.env[siteName] = previousSite;
  });

  it("keeps the contact address in one place", () => {
    process.env[siteName] = site;
    expect(contactEmail).toBe("contactus@bestalumni.net");
    expect(signInLink()).toBe(link);
  });

  it("fails when the site address is missing instead of storing a bare path", () => {
    delete process.env[siteName];
    expect(() => signInLink()).toThrow("Missing NEXT_PUBLIC_SITE_URL");
  });

  it("stores application_received as written in docs/emails.md", () => {
    expect(applicationReceivedEmail(name)).toEqual({
      subject: "BEST Alumni Network - We received your application",
      body: [
        `Dear ${name},`,
        "Thank you for applying to the BEST Alumni Network!",
        "An admin will review your application soon. We look at every application by hand, so it can take a few days. We will write to you as soon as there is a decision.",
        `Any questions? Write to ${contactEmail}.`,
        signOff,
      ].join("\n\n"),
    });
  });

  it("keeps the short thank-you sentence on the page after applying", () => {
    expect(applicationReceivedText).toBe(
      "Thank you, an admin will review your application.",
    );
  });

  it("stores already_applied with one paragraph per status", () => {
    process.env[siteName] = site;
    const intro = [
      `Dear ${name},`,
      "Someone, probably you, just sent the BAN application form with this email address. We already know this address, so we did not create a new application. Here is where things stand:",
    ];
    const closing = ["If you did not send the form, you can ignore this email.", signOff];

    function email(paragraph: string) {
      return {
        subject: "BEST Alumni Network - Where your membership stands",
        body: [...intro, paragraph, ...closing].join("\n\n"),
      };
    }

    expect(
      alreadyAppliedEmail(
        name,
        { applicationStatus: "applied", membershipStatus: null, membershipEnd: null },
        now,
      ),
    ).toEqual(
      email(
        "Your application is still under review. We will write to you as soon as there is a decision.",
      ),
    );

    expect(
      alreadyAppliedEmail(
        name,
        { applicationStatus: "accepted", membershipStatus: null, membershipEnd: null },
        now,
      ),
    ).toEqual(
      email(
        `Your application was accepted! One step is left to become a member: the yearly fee of €10. Sign in to pay: ${link}`,
      ),
    );

    expect(
      alreadyAppliedEmail(
        name,
        {
          applicationStatus: "accepted",
          membershipStatus: "member",
          membershipEnd: new Date("2027-06-01T00:00:00.000Z"),
        },
        now,
      ),
    ).toEqual(
      email(`You are a member until 1 June 2027. Sign in to the members area: ${link}`),
    );

    expect(
      alreadyAppliedEmail(
        name,
        {
          applicationStatus: "accepted",
          membershipStatus: "member",
          membershipEnd: new Date("2026-12-04T12:00:00.000Z"),
        },
        now,
      ),
    ).toEqual(
      email(
        `Your membership ended on 4 December 2026. You can renew it anytime, with no need to apply again. Sign in to renew: ${link}`,
      ),
    );

    const rejected = alreadyAppliedEmail(
      name,
      { applicationStatus: "rejected", membershipStatus: null, membershipEnd: null },
      now,
    );
    expect(rejected).toEqual(
      email(
        `We already reviewed your application and were not able to accept it. If you think we got something wrong, write to ${contactEmail}.`,
      ),
    );
    expect(rejected.body).not.toContain(reason);

    expect(
      alreadyAppliedEmail(
        name,
        {
          applicationStatus: "accepted",
          membershipStatus: "suspended",
          membershipEnd: new Date("2027-06-01T00:00:00.000Z"),
        },
        now,
      ),
    ).toEqual(email(`For questions about your membership, write to ${contactEmail}.`));

    expect(
      alreadyAppliedEmail(
        name,
        { applicationStatus: "accepted", membershipStatus: "cancelled", membershipEnd: null },
        now,
      ),
    ).toEqual(email(`For questions about your membership, write to ${contactEmail}.`));
  });

  it("stores accepted as written in docs/emails.md", () => {
    process.env[siteName] = site;
    const email = acceptedEmail(name);
    expect(email).toEqual({
      subject: "BEST Alumni Network - You're in! One step left",
      body: [
        `Dear ${name},`,
        "Great news: your application to the BEST Alumni Network was accepted!",
        `One step is left to become a member: the yearly fee of €10. Sign in with this email address and you will find the payment page: ${link}`,
        "No password is needed: we send you a sign-in link by email.",
        "As soon as the payment goes through, you are a member, and we will send you everything you need to get started.",
        signOff,
      ].join("\n\n"),
    });
    expect(email.body).not.toContain(reason);
  });

  it("stores rejected as written in docs/emails.md, without the admin's reason", () => {
    const email = rejectedEmail(name);
    expect(email).toEqual({
      subject: "BEST Alumni Network - About your application",
      body: [
        `Dear ${name},`,
        "Thank you for your interest in the BEST Alumni Network.",
        "We reviewed your application, and we are not able to accept it. BAN membership is for BEST alumni and for people closely connected to BEST.",
        `If you think we got something wrong, for example because you were active in a BEST local group, write to ${contactEmail} and tell us more.`,
        "Kind regards,\nThe Board of BEST Alumni Network",
      ].join("\n\n"),
    });
    expect(email.body).not.toContain(reason);
    expect(email.body).not.toContain("Hugs and see you soon!");
  });

  it("answers every sign-in request with the same sentence", () => {
    expect(signInMessage).toBe("If this email can sign in, a link is on its way.");
  });

  it("writes the sign-in link email as written in docs/emails.md", () => {
    const magic = "http://127.0.0.1:3000/sign-in/confirm?token_hash=abc";
    expect(signInLinkEmail(name, magic, "123456")).toEqual(
      emailFromDoc("## 8. Sign-in link", "## 9.", {
        "{{name}}": name,
        "{{magic_link}}": magic,
        "{{code}}": "123456",
      }),
    );
    expect(signInLinkEmail(name, magic, "123456").body).not.toContain("@users.invalid");
  });

  it("writes the add-email message as written in docs/emails.md", () => {
    const addLink = "http://127.0.0.1:3000/add-email?token=abc";
    expect(addEmailEmail(name, addLink)).toEqual(
      emailFromDoc("## 9. Add an email", "\n", {
        "{{name}}": name,
        "{{add_email_link}}": addLink,
      }),
    );
  });

  it("stores welcome, renewed and membership_ended as written in docs/emails.md", () => {
    process.env[siteName] = site;
    const end = new Date("2027-12-05T00:00:00.000Z");
    const values = {
      "{{name}}": name,
      "{{end_date}}": "5 December 2027",
      "{{sign_in_link}}": link,
      "{{contact_email}}": contactEmail,
    };
    expect(welcomeEmail(name, end)).toEqual(
      emailFromDoc("## 5. Welcome", "## 6. Renewed", values),
    );
    expect(renewedEmail(name, end)).toEqual(
      emailFromDoc("## 6. Renewed", "## 7. Membership ended", values),
    );
    expect(membershipEndedEmail(name, end)).toEqual(
      emailFromDoc("## 7. Membership ended", "## 8. Sign-in link", values),
    );
  });
});

describe("dates on the admin pages", () => {
  it("shows a moment in UTC, with the day and the time", () => {
    expect(formatUtcDateTime(new Date("2026-12-07T20:58:30.000Z"))).toBe("7 Dec 2026, 20:58");
    expect(formatUtcDateTime(new Date("2026-06-30T23:30:00.000+02:00"))).toBe("30 Jun 2026, 21:30");
  });
});

function emailFromDoc(
  heading: string,
  nextHeading: string,
  values: Record<string, string>,
): { subject: string; body: string } {
  const doc = readFileSync(join(process.cwd(), "docs/emails.md"), "utf8");
  const start = doc.indexOf(heading);
  const end = nextHeading === "\n" ? doc.length : doc.indexOf(nextHeading, start + heading.length);
  const section = doc.slice(start, end);
  const subject = section.match(/\*\*Subject:\*\* (.+)/)?.[1]?.trim() ?? "";
  let body = section.slice(section.indexOf("Dear ")).trim();
  for (const [key, value] of Object.entries(values)) {
    body = body.replaceAll(key, value);
  }
  return { subject, body: `${body}\n\n${signOff}` };
}
