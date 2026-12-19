import Link from "next/link";
import type { AdminPerson } from "@/lib/admin-membership";
import { formatUtcDate } from "@/lib/messages";
import { StateChip } from "../state-chip";

const tabs = [
  { label: "Profile", path: "" },
  { label: "Payments", path: "/payments" },
] as const;

// The top of a member's pages (R31), as in the board mock-up: the way back
// to the list, the name, the member number, end date and state, then the
// two tabs, Profile and Payments.
export function MemberHead({
  person,
  memberNumber,
  current,
}: {
  person: AdminPerson;
  memberNumber: number | null;
  current: (typeof tabs)[number]["label"];
}) {
  const base = `/admin/members/${person.id}`;
  return (
    <>
      <p>
        <Link href="/admin/members">← Members</Link>
      </p>
      <h1>{person.fullName}</h1>
      <p className="meta">
        <span>
          {memberNumber ? `Member no. ${memberNumber}` : "No member number"}
          {person.endsAt ? ` · end date ${formatUtcDate(person.endsAt)}` : ""}
        </span>
        <StateChip state={person.state} />
      </p>
      <nav aria-label="Member" className="tabs">
        {tabs.map((tab) => (
          <Link
            key={tab.label}
            href={`${base}${tab.path}`}
            aria-current={tab.label === current ? "page" : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
