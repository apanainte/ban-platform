import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { activityTabs, adminMenu, isCurrent } from "./admin-menu";

const [dashboard, applications, members, posts, activity] = adminMenu;

describe("admin side menu (R29)", () => {
  it("lists the admin pages in the agreed order", () => {
    expect(adminMenu.map((item) => item.label)).toEqual(["Dashboard", "Applications", "Members", "Posts", "Activity"]);
    expect(activityTabs.map((tab) => tab.label)).toEqual(["Outbox", "Audit"]);
  });

  it("links only to pages that exist", () => {
    for (const { href } of [...adminMenu, ...activityTabs]) {
      expect(existsSync(join(process.cwd(), "app", href, "page.tsx")), href).toBe(true);
    }
  });

  it("marks one item as the current page, including the pages under it", () => {
    expect(isCurrent(applications, "/admin")).toBe(true);
    expect(isCurrent(applications, "/admin/members")).toBe(false);
    expect(isCurrent(members, "/admin/members/20000000-0000-4000-8000-000000000001/payments")).toBe(true);
    expect(isCurrent(activity, "/admin/activity/audit")).toBe(true);
    expect(isCurrent(dashboard, "/admin/activity/audit")).toBe(false);
    expect(isCurrent(members, "/admin/members-old")).toBe(false);
    expect(isCurrent(posts, "/admin/posts")).toBe(true);
  });
});
