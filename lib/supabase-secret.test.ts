import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("secret key", () => {
  it("is read from SUPABASE_SECRET_KEY and not from a NEXT_PUBLIC_ variable", () => {
    const source = readFileSync(join(process.cwd(), "lib/supabase-secret.ts"), "utf8");
    expect(source).toContain("process.env.SUPABASE_SECRET_KEY");
    expect(source).not.toMatch(/NEXT_PUBLIC_[A-Z0-9_]*SECRET/);
    expect(source).toContain('import "server-only"');
  });
});
