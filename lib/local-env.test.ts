import { describe, expect, it } from "vitest";
import { localEnvFile } from "./local-env";

const status = {
  API_URL: "http://127.0.0.1:54321",
  PUBLISHABLE_KEY: "local-publishable-value",
  SECRET_KEY: "local-secret-value",
};

describe("npm run env:local (ADR-030)", () => {
  it("writes the local stack values, with no Stripe key and no sending", () => {
    const file = localEnvFile(status);
    expect(file).toContain("NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321\n");
    expect(file).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local-publishable-value\n");
    expect(file).toContain("SUPABASE_SECRET_KEY=local-secret-value\n");
    expect(file).toContain("STRIPE_SECRET_KEY=\n");
    expect(file).toContain("SEND_EMAILS=\n");
    expect(file).toContain("SMTP_PORT=54325\n");
  });

  it("refuses when the stack is not running or is not local", () => {
    expect(() => localEnvFile({})).toThrow(/local stack running/);
    expect(() => localEnvFile({ ...status, API_URL: "https://abc.supabase.co" })).toThrow(/local stack/);
  });
});
