import type { MembershipStatus } from "./membership";

export type ActiveMemberCase = {
  name: string;
  status: MembershipStatus;
  // ISO-8601 instant, or null when the membership has no end.
  membershipEnd: string | null;
  asOf: string;
  expected: boolean;
};

const asOf = "2026-12-05T12:00:00.000Z";
const future = "2027-06-01T00:00:00.000Z";

// The same list is run against the SQL function by npm run test:db.
export const activeMemberCases: ActiveMemberCase[] = [
  {
    name: "applied",
    status: "applied",
    membershipEnd: future,
    asOf,
    expected: false,
  },
  {
    name: "rejected",
    status: "rejected",
    membershipEnd: future,
    asOf,
    expected: false,
  },
  {
    name: "accepted",
    status: "accepted",
    membershipEnd: future,
    asOf,
    expected: false,
  },
  {
    name: "member while the end date is in the future",
    status: "member",
    membershipEnd: future,
    asOf,
    expected: true,
  },
  {
    name: "member the day the end date has passed",
    status: "member",
    membershipEnd: "2026-12-04T12:00:00.000Z",
    asOf,
    expected: false,
  },
  {
    name: "member at an end date exactly now",
    status: "member",
    membershipEnd: asOf,
    asOf,
    expected: false,
  },
  {
    name: "suspended",
    status: "suspended",
    membershipEnd: future,
    asOf,
    expected: false,
  },
  {
    name: "cancelled",
    status: "cancelled",
    membershipEnd: future,
    asOf,
    expected: false,
  },
  {
    name: "member with no end date",
    status: "member",
    membershipEnd: null,
    asOf,
    expected: false,
  },
  {
    name: "member six days after the end, with no grace week",
    status: "member",
    membershipEnd: "2026-11-29T12:00:00.000Z",
    asOf,
    expected: false,
  },
  {
    name: "member one millisecond before the end",
    status: "member",
    membershipEnd: "2026-12-05T12:00:00.001Z",
    asOf,
    expected: true,
  },
  {
    name: "member one millisecond after the end",
    status: "member",
    membershipEnd: "2026-12-05T11:59:59.999Z",
    asOf,
    expected: false,
  },
];
