import Link from "next/link";

export const accountTabs = [
  { label: "Personal details", href: "/members/account" },
  { label: "Membership and payments", href: "/members/account/membership" },
  { label: "Login, email and data", href: "/members/account/login" },
] as const;

export type AccountTab = (typeof accountTabs)[number]["label"];

// My Account (R32), as in the board mock-up (ADR-027): one title and three
// tabs, the current one marked.
export function AccountTabs({ current }: { current: AccountTab }) {
  return (
    <>
      <h1>My Account</h1>
      <nav aria-label="My Account" className="tabs">
        {accountTabs.map((tab) => (
          <Link key={tab.href} href={tab.href} aria-current={tab.label === current ? "page" : undefined}>
            {tab.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
