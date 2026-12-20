// The admin side menu (R29), in the order the PRD gives. Events joins it in
// Phase 2. An item is the current page for its own address and the pages
// under `section`. /admin/activity itself is a redirect to the outbox tab, in
// next.config.ts, so Activity links to the tab directly.
export const adminMenu = [
  { href: "/admin/dashboard", label: "Dashboard", section: "/admin/dashboard" },
  { href: "/admin", label: "Applications", section: null },
  { href: "/admin/members", label: "Members", section: "/admin/members" },
  { href: "/admin/posts", label: "Posts", section: "/admin/posts" },
  { href: "/admin/activity/outbox", label: "Activity", section: "/admin/activity" },
] as const;

export type AdminMenuItem = (typeof adminMenu)[number];

export function isCurrent(item: AdminMenuItem, pathname: string): boolean {
  if (pathname === item.href) {
    return true;
  }
  return item.section !== null && (pathname === item.section || pathname.startsWith(`${item.section}/`));
}

// The two tabs of Activity (R29): the outbox (R22) and the audit log (R21).
export const activityTabs = [
  { href: "/admin/activity/outbox", label: "Outbox" },
  { href: "/admin/activity/audit", label: "Audit" },
] as const;
