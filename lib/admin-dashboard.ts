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

// Yearly income on the dashboard (R16; Andrei, 2026-12-19): what was paid
// in the last 12 months, from every recorded payment whatever its method,
// including payments of people who later deleted their account. A waived
// year (R44) is not a payment of money, so it is not counted. Refunds made
// in Stripe are not recorded, so they are not taken off.
//
// "The last 12 months" runs from the day after the same day a year ago up
// to today, in UTC, both ends included. Both ends are chosen on purpose: a
// yearly renewal falls on its anniversary, so starting a day later counts
// it once, never twice. On 29 February the window starts on 2 March of the
// year before (Date.UTC rolls 30 February forward), so it stays 365 days.
// Totals are kept per currency and summed in cents.
export type IncomeTotal = { currency: string; cents: number; payments: number };

export function incomeSince(now: Date): string {
  const since = new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), now.getUTCDate() + 1));
  return since.toISOString().slice(0, 10);
}

export function sumIncome(rows: readonly { amount: number | string; currency: string }[]): IncomeTotal[] {
  const totals = new Map<string, IncomeTotal>();
  for (const row of rows) {
    const total = totals.get(row.currency) ?? { currency: row.currency, cents: 0, payments: 0 };
    total.cents += Math.round(Number(row.amount) * 100);
    total.payments += 1;
    totals.set(row.currency, total);
  }
  // EUR, the membership currency, first; any other after it by code.
  return [...totals.values()].sort((a, b) =>
    a.currency === b.currency ? 0 : a.currency === "EUR" ? -1 : b.currency === "EUR" ? 1 : a.currency.localeCompare(b.currency),
  );
}

const incomePageSize = 1000;

export async function loadIncome(supabase: SupabaseClient, now: Date): Promise<IncomeTotal[]> {
  const since = incomeSince(now);
  const today = now.toISOString().slice(0, 10);
  const rows: { amount: number | string; currency: string }[] = [];
  for (let from = 0; ; from += incomePageSize) {
    const { data, error } = await supabase
      .from("payments")
      .select("amount, currency")
      .gte("paid_on", since)
      .lte("paid_on", today)
      .neq("method", "waived")
      .order("id")
      .range(from, from + incomePageSize - 1);
    if (error) {
      throw error;
    }
    rows.push(...(data ?? []));
    if ((data ?? []).length < incomePageSize) {
      return sumIncome(rows);
    }
  }
}

export function formatMoney(total: IncomeTotal): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: total.currency }).format(total.cents / 100);
}
