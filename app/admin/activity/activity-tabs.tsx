import Link from "next/link";
import { activityTabs } from "@/lib/admin-menu";

// Activity (R29): the outbox and the audit log, as two tabs.
export function ActivityTabs({ current }: { current: (typeof activityTabs)[number]["href"] }) {
  return (
    <nav aria-label="Activity" className="tabs">
      {activityTabs.map((tab) => (
        <Link key={tab.href} href={tab.href} aria-current={tab.href === current ? "page" : undefined}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
