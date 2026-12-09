import type { SupabaseClient } from "@supabase/supabase-js";
import type { MemberRow } from "./admin-members";

// The dashboard (R16). The page passes members, leave events and one clock
// reading. loadLeftEvents uses the caller's client, so row-level security applies.

export type LeftEvent = {
  personId: string;
  action: "suspend" | "account_deleted";
  at: Date;
};

export type Dashboard = {
  counts: { applied: number; accepted: number; active: number; expired: number; suspended: number };
  joined: { member: MemberRow; at: Date }[];
  left: { member: MemberRow; why: "expired" | "suspended" | "account deleted"; at: Date }[];
  expiringSoon: MemberRow[];
};

const expiringDays = 30;
const dayMs = 24 * 60 * 60 * 1000;
type Marks = { suspend: Date | null; deleted: Date | null };
type RawLeft = { target_person_id: string | null; action: string; created_at: string };

export function monthStartUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export async function loadLeftEvents(supabase: SupabaseClient, since: Date): Promise<LeftEvent[]> {
  const { data, error } = await supabase
    .from("audit_log")
    .select("target_person_id, action, created_at")
    .in("action", ["suspend", "account_deleted"])
    .gte("created_at", since.toISOString());
  if (error) {
    throw error;
  }
  const events: LeftEvent[] = [];
  for (const row of (data ?? []) as unknown as RawLeft[]) {
    if (row.target_person_id && (row.action === "suspend" || row.action === "account_deleted")) {
      events.push({ personId: row.target_person_id, action: row.action, at: new Date(row.created_at) });
    }
  }
  return events;
}

export function buildDashboard(
  members: readonly MemberRow[],
  events: readonly LeftEvent[],
  now: Date,
): Dashboard {
  const start = monthStartUtc(now);
  const horizon = now.getTime() + expiringDays * dayMs;
  const counts: Dashboard["counts"] = { applied: 0, accepted: 0, active: 0, expired: 0, suspended: 0 };
  const joined: Dashboard["joined"] = [];
  const left: Dashboard["left"] = [];
  const expiringSoon: MemberRow[] = [];
  const marks = latestLeave(events, start);

  for (const member of members) {
    if (member.state !== "rejected" && member.state !== "cancelled") {
      counts[member.state] += 1;
    }
    if (member.joinedAt && member.joinedAt >= start && member.joinedAt <= now) {
      joined.push({ member, at: member.joinedAt });
    }
    const gone = leftThisMonth(member, marks, start);
    if (gone) {
      left.push(gone);
    }
    if (member.state === "active" && member.endsAt && member.endsAt.getTime() <= horizon) {
      expiringSoon.push(member);
    }
  }

  joined.sort((a, b) => byDateThenName(a.at, b.at, a.member, b.member));
  left.sort((a, b) => byDateThenName(a.at, b.at, a.member, b.member));
  expiringSoon.sort((a, b) => byDateThenName(a.endsAt ?? now, b.endsAt ?? now, a, b));
  return { counts, joined, left, expiringSoon };
}

// Listed only while the current state still matches. Reactivated is not here.
function leftThisMonth(member: MemberRow, marks: Map<string, Marks>, start: Date): Dashboard["left"][number] | null {
  const found = marks.get(member.id);
  if (member.state === "expired" && member.endsAt && member.endsAt >= start) {
    return { member, why: "expired", at: member.endsAt };
  }
  if (member.state === "suspended" && found?.suspend) {
    return { member, why: "suspended", at: found.suspend };
  }
  if (member.state === "cancelled" && found?.deleted) {
    return { member, why: "account deleted", at: found.deleted };
  }
  return null;
}

function latestLeave(events: readonly LeftEvent[], start: Date): Map<string, Marks> {
  const marks = new Map<string, Marks>();
  for (const event of events) {
    if (event.at < start) {
      continue;
    }
    const current = marks.get(event.personId) ?? { suspend: null, deleted: null };
    if (event.action === "suspend" && (current.suspend === null || event.at > current.suspend)) {
      current.suspend = event.at;
    }
    if (event.action === "account_deleted" && (current.deleted === null || event.at > current.deleted)) {
      current.deleted = event.at;
    }
    marks.set(event.personId, current);
  }
  return marks;
}

function byDateThenName(aAt: Date, bAt: Date, a: MemberRow, b: MemberRow): number {
  const byTime = aAt.getTime() - bAt.getTime();
  return byTime || a.fullName.localeCompare(b.fullName, "en") || a.id.localeCompare(b.id);
}
