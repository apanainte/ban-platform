// A person is an active member when their status is "member" and the end
// of their paid membership is still in the future. Expired is never stored.
// Keep this identical to public.is_active_member in
// supabase/migrations/20261205180000_data_model.sql.

export const membershipStatuses = [
  "applied",
  "rejected",
  "accepted",
  "member",
  "suspended",
  "cancelled",
] as const;

export type MembershipStatus = (typeof membershipStatuses)[number];

export function isActiveMember(
  status: MembershipStatus,
  membershipEnd: Date | null,
  asOf: Date,
): boolean {
  return (
    status === "member" &&
    membershipEnd !== null &&
    membershipEnd.getTime() > asOf.getTime()
  );
}
