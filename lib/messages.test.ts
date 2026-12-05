import { describe, expect, it } from "vitest";
import {
  acceptedEmailBody,
  alreadyAppliedEmailBody,
  applicationReceivedText,
  rejectedEmailBody,
  signInMessage,
} from "./messages";

const now = new Date("2026-12-05T12:00:00.000Z");
const site = "http://127.0.0.1:3000";
const reason = "The application did not show a link to BEST. Synthetic reason, for admins only.";

describe("emails", () => {
  it("uses the same words on the page and in the received email", () => {
    expect(applicationReceivedText).toBe(
      "Thank you, an admin will review your application.",
    );
  });

  it("tells an accepted applicant that payment is the remaining step", () => {
    const body = acceptedEmailBody(site);
    expect(body).toMatch(/Congratulations/);
    expect(body).toMatch(/payment/);
    expect(body).toContain("http://127.0.0.1:3000/");
    expect(body).not.toContain(reason);
  });

  it("keeps the rejection reason out of the email", () => {
    const body = rejectedEmailBody();
    expect(body).toMatch(/not able to accept/i);
    expect(body).not.toContain(reason);
    expect(body).not.toMatch(/reason/i);
  });

  it("tells the address owner where they are, and no one else", () => {
    expect(
      alreadyAppliedEmailBody(
        { applicationStatus: "applied", membershipStatus: null, membershipEnd: null },
        site,
        now,
      ),
    ).toBe("Your application is under review.");

    expect(
      alreadyAppliedEmailBody(
        { applicationStatus: "accepted", membershipStatus: null, membershipEnd: null },
        site,
        now,
      ),
    ).toContain("http://127.0.0.1:3000/");

    expect(
      alreadyAppliedEmailBody(
        {
          applicationStatus: "accepted",
          membershipStatus: "member",
          membershipEnd: new Date("2027-06-01T00:00:00.000Z"),
        },
        site,
        now,
      ),
    ).toBe("You are a member until 1 June 2027.");

    const expired = alreadyAppliedEmailBody(
      {
        applicationStatus: "accepted",
        membershipStatus: "member",
        membershipEnd: new Date("2026-12-04T12:00:00.000Z"),
      },
      site,
      now,
    );
    expect(expired).toMatch(/ended on 4 December 2026/);
    expect(expired).toContain("http://127.0.0.1:3000/");

    expect(
      alreadyAppliedEmailBody(
        { applicationStatus: "rejected", membershipStatus: null, membershipEnd: null },
        site,
        now,
      ),
    ).toBe("Your application was not accepted.");

    expect(
      alreadyAppliedEmailBody(
        {
          applicationStatus: "accepted",
          membershipStatus: "suspended",
          membershipEnd: new Date("2027-06-01T00:00:00.000Z"),
        },
        site,
        now,
      ),
    ).toBe("Your membership is suspended.");

    expect(
      alreadyAppliedEmailBody(
        { applicationStatus: "accepted", membershipStatus: "cancelled", membershipEnd: null },
        site,
        now,
      ),
    ).toBe("Your account is cancelled.");
  });

  it("answers every sign-in request with the same sentence", () => {
    expect(signInMessage).toBe("If this email can sign in, a link is on its way.");
  });
});
