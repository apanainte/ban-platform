// The admin side menu (R29), in the order the PRD gives. Events joins it in
// Phase 2.
export const adminMenu = [
  { href: "/admin/dashboard", label: "Dashboard" },
  { href: "/admin", label: "Applications" },
  { href: "/admin/members", label: "Members" },
  { href: "/admin/todo", label: "To do" },
  { href: "/admin/outbox", label: "Outbox" },
  { href: "/admin/audit", label: "Audit" },
] as const;
