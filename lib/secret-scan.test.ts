import { describe, expect, it } from "vitest";
import { findSecretsInText } from "./secret-scan";

function shaped(parts: string[]): string {
  return parts.join("_");
}

function jwt(role: string): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ role })).toString("base64url");
  return `${header}.${payload}.signature`;
}

describe("findSecretsInText", () => {
  it("flags key-shaped text and ignores empty values and documented prefixes", () => {
    const stripe = shaped(["sk", "test", "FAKE000000000000"]);
    const live = shaped(["sk", "live", "FAKE000000000000"]);
    const restricted = shaped(["rk", "test", "FAKE000000000000"]);
    const restrictedLive = shaped(["rk", "live", "FAKE000000000000"]);
    const webhook = shaped(["whsec", "FAKE000000000000"]);
    const secretKey = shaped(["sb", "secret", "FAKE000000000000"]);
    const barePrefix = shaped(["sk", "test", ""]);
    const bareSecret = shaped(["sb", "secret", ""]);

    const text = [
      `token=${stripe}`,
      `live=${live}`,
      `restricted=${restricted}`,
      `restrictedLive=${restrictedLive}`,
      `webhook=${webhook}`,
      `secret=${secretKey}`,
      `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=`,
      `SUPABASE_SECRET_KEY=`,
      `documented ${barePrefix}, stays`,
      `documented ${bareSecret}, stays`,
      `anon=${jwt("anon")}`,
      `service=${jwt("service_role")}`,
    ].join("\n");

    expect(findSecretsInText(text)).toEqual([
      { line: 1, kind: "sk_test_" },
      { line: 2, kind: "sk_live_" },
      { line: 3, kind: "rk_test_" },
      { line: 4, kind: "rk_live_" },
      { line: 5, kind: "whsec_" },
      { line: 6, kind: "sb_secret_" },
      { line: 12, kind: "supabase_service_role" },
    ]);
  });
});
