import { describe, expect, it } from "vitest";
import { isActiveMember } from "./membership";
import { mayReceiveSignInLink, pageFor, personState, type KnownPlace } from "./person-state";

const now = new Date("2026-12-05T12:00:00.000Z");
const yesterday = new Date("2026-12-04T12:00:00.000Z");
const future = new Date("2027-06-01T00:00:00.000Z");

function place(overrides: Partial<KnownPlace> = {}): KnownPlace {
  return {
    applicationStatus: null,
    membershipStatus: null,
    membershipEnd: null,
    ...overrides,
  };
}

describe("personState", () => {
  it("returns applied, rejected and accepted from the application when there is no membership", () => {
    expect(personState(place({ applicationStatus: "applied" }), now).state).toBe("applied");
    expect(personState(place({ applicationStatus: "rejected" }), now).state).toBe("rejected");
    expect(personState(place({ applicationStatus: "accepted" }), now).state).toBe("accepted");
  });

  it("treats a member as active only while the end date is still ahead", () => {
    const active = personState(
      place({ membershipStatus: "member", membershipEnd: future, applicationStatus: "rejected" }),
      now,
    );
    expect(active).toEqual({ state: "active", endsAt: future });
    expect(isActiveMember("member", future, now)).toBe(true);
  });

  it("refuses a member whose end date was yesterday", () => {
    const view = personState(
      place({ membershipStatus: "member", membershipEnd: yesterday }),
      now,
    );
    expect(view.state).toBe("expired");
    expect(isActiveMember("member", yesterday, now)).toBe(false);
    expect(pageFor(view)).toBe("/renew");
  });

  it("refuses a member whose end date is exactly now", () => {
    const view = personState(
      place({ membershipStatus: "member", membershipEnd: now }),
      now,
    );
    expect(view.state).toBe("expired");
    expect(isActiveMember("member", now, now)).toBe(false);
  });

  it("lets membership status win over the application", () => {
    expect(
      personState(
        place({
          membershipStatus: "suspended",
          membershipEnd: future,
          applicationStatus: "accepted",
        }),
        now,
      ).state,
    ).toBe("suspended");
    expect(
      personState(
        place({ membershipStatus: "cancelled", applicationStatus: "accepted" }),
        now,
      ).state,
    ).toBe("cancelled");
  });

  it("sends a sign-in link to every state except cancelled", () => {
    expect(mayReceiveSignInLink(null)).toBe(true);
    expect(mayReceiveSignInLink("member")).toBe(true);
    expect(mayReceiveSignInLink("suspended")).toBe(true);
    expect(mayReceiveSignInLink("cancelled")).toBe(false);
  });

  it("sends each state to one page", () => {
    expect(pageFor({ state: "active" })).toBe("/members");
    expect(pageFor({ state: "accepted" })).toBe("/pay");
    expect(pageFor({ state: "expired" })).toBe("/renew");
    expect(pageFor({ state: "applied" })).toBe("/status");
    expect(pageFor({ state: "rejected" })).toBe("/status");
    expect(pageFor({ state: "suspended" })).toBe("/status");
    expect(pageFor({ state: "cancelled" })).toBe("/status");
  });
});
