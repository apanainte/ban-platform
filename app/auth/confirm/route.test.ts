import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { verifyOtp } = vi.hoisted(() => ({ verifyOtp: vi.fn() }));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { verifyOtp, signOut: vi.fn() } }),
}));

vi.mock("@/lib/read-person-state", () => ({
  readPersonState: async () => ({ signedIn: true, isAdmin: true }),
}));

vi.mock("@/lib/supabase-secret", () => ({
  createSecretClient: () => ({}),
}));

import { GET, POST } from "./route";

// R45: opening the link never signs in; only the button's post does.
describe("sign-in link", () => {
  beforeEach(() => {
    verifyOtp.mockReset();
    verifyOtp.mockResolvedValue({ error: null });
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test";
  });

  it("sends a GET of an old link to the page with the button, checking nothing", () => {
    const response = GET(new NextRequest("http://127.0.0.1:3000/auth/confirm?token_hash=abc%2B1&type=magiclink"));
    expect(response.headers.get("Location")).toBe("/sign-in/confirm?token_hash=abc%2B1");
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  function post(origin: string | null, tokenHash = "abc"): NextRequest {
    const body = new URLSearchParams({ token_hash: tokenHash });
    const headers: Record<string, string> = {
      "content-type": "application/x-www-form-urlencoded",
      host: "127.0.0.1:3000",
    };
    if (origin) {
      headers.origin = origin;
    }
    return new NextRequest("http://127.0.0.1:3000/auth/confirm", { method: "POST", body, headers });
  }

  it("signs in when the button posts the token from this site", async () => {
    const response = await POST(post("http://127.0.0.1:3000"));
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: "abc", type: "magiclink" });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/admin");
  });

  it("refuses a post from another site, and an empty token", async () => {
    const foreign = await POST(post("https://evil.example.com"));
    expect(foreign.headers.get("Location")).toBe("/sign-in?error=1");
    const empty = await POST(post("http://127.0.0.1:3000", ""));
    expect(empty.headers.get("Location")).toBe("/sign-in?error=1");
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("sends a used or expired token back to the sign-in page", async () => {
    verifyOtp.mockResolvedValue({ error: new Error("expired") });
    const response = await POST(post(null));
    expect(response.headers.get("Location")).toBe("/sign-in?error=1");
  });
});
