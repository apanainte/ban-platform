import { beforeEach, describe, expect, it, vi } from "vitest";

const headerGet = vi.fn((name: string) => {
  if (name === "host" || name === "x-forwarded-host") {
    return "evil.example";
  }
  if (name === "x-forwarded-proto") {
    return "https";
  }
  return null;
});

vi.mock("next/headers", () => ({
  headers: async () => ({ get: headerGet }),
}));

import { alreadyAppliedEmail } from "./messages";
import { requireSiteUrl } from "./site";

const siteName = "NEXT_PUBLIC_SITE_URL";

describe("site address", () => {
  const previous = process.env[siteName];

  beforeEach(() => {
    headerGet.mockClear();
    if (previous === undefined) {
      delete process.env[siteName];
      return;
    }
    process.env[siteName] = previous;
  });

  it("builds the sign-in link from NEXT_PUBLIC_SITE_URL and ignores a forged Host header", () => {
    process.env[siteName] = "http://members.example";
    const email = alreadyAppliedEmail(
      "Synthetic Person 05",
      { applicationStatus: "accepted", membershipStatus: null, membershipEnd: null },
      new Date("2026-12-05T12:00:00.000Z"),
    );

    expect(email.body).toContain("http://members.example/sign-in");
    expect(email.body).not.toContain("evil.example");
    expect(headerGet).not.toHaveBeenCalled();
    expect(requireSiteUrl()).toBe("http://members.example");
  });

  it("fails loudly when NEXT_PUBLIC_SITE_URL is missing", () => {
    delete process.env[siteName];
    expect(() =>
      alreadyAppliedEmail(
        "Synthetic Person 05",
        { applicationStatus: "accepted", membershipStatus: null, membershipEnd: null },
        new Date("2026-12-05T12:00:00.000Z"),
      ),
    ).toThrow("Missing NEXT_PUBLIC_SITE_URL");
    expect(headerGet).not.toHaveBeenCalled();
    if (previous === undefined) {
      delete process.env[siteName];
      return;
    }
    process.env[siteName] = previous;
  });
});
