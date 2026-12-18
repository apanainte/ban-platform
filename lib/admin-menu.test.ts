import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { adminMenu } from "./admin-menu";

describe("admin side menu (R29)", () => {
  it("lists the admin pages in the agreed order", () => {
    expect(adminMenu.map((item) => item.label)).toEqual([
      "Dashboard",
      "Applications",
      "Members",
      "To do",
      "Outbox",
      "Audit",
    ]);
  });

  it("links only to pages that exist", () => {
    for (const { href } of adminMenu) {
      expect(existsSync(join(process.cwd(), "app", href, "page.tsx")), href).toBe(true);
    }
  });
});
