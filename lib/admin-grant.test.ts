import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { grantAdmin, grantFailed, grantMessage, normaliseGrantEmail } from "./admin-grant";

function fakeRpc(answer: { data: unknown; error: { message: string } | null }) {
  const calls: unknown[] = [];
  const client = {
    async rpc(name: string, args: unknown) {
      calls.push([name, args]);
      return answer;
    },
  } as unknown as SupabaseClient;
  return { client, calls };
}

describe("admin:grant (R42)", () => {
  it("normalises the email and refuses anything that is not one", () => {
    expect(normaliseGrantEmail("  Synthetic.Admin@Example.com ")).toBe("synthetic.admin@example.com");
    expect(normaliseGrantEmail(undefined)).toBeNull();
    expect(normaliseGrantEmail("")).toBeNull();
    expect(normaliseGrantEmail("no-at-sign")).toBeNull();
    expect(normaliseGrantEmail("two@at@example.com")).toBeNull();
  });

  it("fails only for an unknown email, a cancelled or a suspended person", () => {
    expect(grantFailed("granted")).toBe(false);
    expect(grantFailed("already_admin")).toBe(false);
    expect(grantFailed("unknown_email")).toBe(true);
    expect(grantFailed("cancelled")).toBe(true);
    expect(grantFailed("suspended")).toBe(true);
  });

  it("says what happened", () => {
    const email = "synthetic.admin@example.com";
    expect(grantMessage("granted", email)).toContain("is now an admin");
    expect(grantMessage("already_admin", email)).toContain("Nothing changed");
    expect(grantMessage("unknown_email", email)).toContain("apply or be imported first");
    expect(grantMessage("cancelled", email)).toContain("cancelled");
    expect(grantMessage("suspended", email)).toContain("Reactivate them first");
  });

  it("calls grant_admin and returns its answer", async () => {
    const { client, calls } = fakeRpc({ data: "granted", error: null });
    await expect(grantAdmin(client, "synthetic.admin@example.com")).resolves.toBe("granted");
    expect(calls).toEqual([["grant_admin", { p_email: "synthetic.admin@example.com" }]]);
  });

  it("throws on an error or an unexpected answer", async () => {
    await expect(
      grantAdmin(fakeRpc({ data: null, error: { message: "denied" } }).client, "a@example.com"),
    ).rejects.toThrow("denied");
    await expect(
      grantAdmin(fakeRpc({ data: "maybe", error: null }).client, "a@example.com"),
    ).rejects.toThrow("Unexpected");
  });
});
