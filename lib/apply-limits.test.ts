import { describe, expect, it } from "vitest";
import { clientAddress, clientHash } from "./apply-limits";
import { spamTrapField, spamTrapFilled } from "./spam-trap";

// R47, ADR-029.
describe("limits on the application form (R47)", () => {
  it("takes the address Vercel sets on Vercel", () => {
    const headers = new Headers({ "x-real-ip": "192.0.2.1", "x-forwarded-for": "10.0.0.1, 192.0.2.9" });
    expect(clientAddress(headers, true)).toBe("192.0.2.1");
  });

  it("elsewhere takes the last forwarded address, not one a visitor typed", () => {
    const headers = new Headers({ "x-real-ip": "10.9.9.9", "x-forwarded-for": "10.0.0.1, 192.0.2.9" });
    expect(clientAddress(headers, false)).toBe("192.0.2.9");
    expect(clientAddress(new Headers({ "x-forwarded-for": "192.0.2.5" }), true)).toBe("192.0.2.5");
  });

  it("shares one key when no address is known", () => {
    expect(clientAddress(new Headers(), false)).toBe("unknown");
    expect(clientAddress(new Headers({ "x-forwarded-for": " " }), false)).toBe("unknown");
  });

  it("stores a hash, never the address", () => {
    const hash = clientHash("192.0.2.1");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain("192.0.2.1");
    expect(clientHash("192.0.2.1")).toBe(hash);
    expect(clientHash("192.0.2.2")).not.toBe(hash);
  });

  it("sees a filled-in spam trap, and not an empty one", () => {
    const empty = new FormData();
    empty.set(spamTrapField, " ");
    expect(spamTrapFilled(empty)).toBe(false);
    expect(spamTrapFilled(new FormData())).toBe(false);
    const filled = new FormData();
    filled.set(spamTrapField, "https://spam.example.com");
    expect(spamTrapFilled(filled)).toBe(true);
  });
});
