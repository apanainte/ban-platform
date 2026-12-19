import { describe, expect, it } from "vitest";
import type { MemberRow } from "./admin-members";
import { buildDashboard, formatMoney, incomeSince, monthStartUtc, sumIncome, type LeftEvent } from "./admin-dashboard";

const now = new Date("2026-06-15T12:00:00.000Z");
const start = new Date("2026-06-01T00:00:00.000Z");
const mayEnd = new Date("2026-05-31T23:59:59.000Z");
const dayMs = 24 * 60 * 60 * 1000;

const at = (iso: string): Date => new Date(iso);

function member(id: string, fullName: string, over: Partial<MemberRow> = {}): MemberRow {
  return {
    id,
    firstName: fullName,
    surname: "",
    fullName,
    emails: [],
    whatsappNumber: null,
    localGroups: [],
    state: "applied",
    endsAt: null,
    joinedAt: null,
    lastPayment: null,
    lists: [],
    whatsapp: { inviteOpenedAt: null, inCommunityAt: null },
    ...over,
  };
}

const daysAfter = (days: number): Date => new Date(now.getTime() + days * dayMs);

describe("buildDashboard", () => {
  it("counts every listed state and skips rejected and cancelled", () => {
    const dashboard = buildDashboard(
      [
        member("1", "Ada", { state: "applied" }),
        member("2", "Ben", { state: "accepted" }),
        member("3", "Cal", { state: "rejected" }),
        member("4", "Dia", { state: "active" }),
        member("5", "Eve", { state: "active" }),
        member("6", "Fay", { state: "expired" }),
        member("7", "Gus", { state: "suspended" }),
        member("8", "Hal", { state: "cancelled" }),
      ],
      [],
      now,
    );
    expect(dashboard.counts).toEqual({ applied: 1, accepted: 1, active: 2, expired: 1, suspended: 1 });
  });

  it("joins from month start through now, and skips the previous month and no membership", () => {
    const dashboard = buildDashboard(
      [
        member("on", "On", { joinedAt: start }),
        member("before", "Before", { joinedAt: mayEnd }),
        member("none", "None"),
        member("clock", "Clock", { joinedAt: now }),
        member("after", "After", { joinedAt: new Date(now.getTime() + 1) }),
      ],
      [],
      now,
    );
    expect(dashboard.joined.map((row) => [row.member.id, row.at.toISOString()])).toEqual([
      ["on", "2026-06-01T00:00:00.000Z"],
      ["clock", "2026-06-15T12:00:00.000Z"],
    ]);
  });

  it("lists who left this month only while the current state still matches", () => {
    const events: LeftEvent[] = [
      { personId: "sus", action: "suspend", at: at("2026-06-10T08:00:00.000Z") },
      { personId: "sus", action: "suspend", at: at("2026-06-02T00:00:00.000Z") },
      { personId: "old", action: "suspend", at: mayEnd },
      { personId: "back", action: "suspend", at: at("2026-06-03T00:00:00.000Z") },
      { personId: "gone", action: "account_deleted", at: at("2026-06-08T00:00:00.000Z") },
    ];
    const dashboard = buildDashboard(
      [
        member("exp", "Exp", { state: "expired", endsAt: start }),
        member("old-exp", "Old exp", { state: "expired", endsAt: mayEnd }),
        member("sus", "Sus", { state: "suspended" }),
        member("old", "Old sus", { state: "suspended" }),
        member("back", "Back", { state: "active" }),
        member("gone", "Gone", { state: "cancelled" }),
      ],
      events,
      now,
    );
    expect(dashboard.left.map((row) => [row.member.id, row.why, row.at.toISOString()])).toEqual([
      ["exp", "expired", "2026-06-01T00:00:00.000Z"],
      ["gone", "account deleted", "2026-06-08T00:00:00.000Z"],
      ["sus", "suspended", "2026-06-10T08:00:00.000Z"],
    ]);
  });

  it("lists active members ending within 30 days, and not expired or suspended", () => {
    const dashboard = buildDashboard(
      [
        member("ten", "Ten", { state: "active", endsAt: daysAfter(10) }),
        member("edge", "Edge", { state: "active", endsAt: daysAfter(30) }),
        member("late", "Late", { state: "active", endsAt: daysAfter(31) }),
        member("exp", "Exp", { state: "expired", endsAt: daysAfter(10) }),
        member("sus", "Sus", { state: "suspended", endsAt: daysAfter(10) }),
      ],
      [],
      now,
    );
    expect(dashboard.expiringSoon.map((row) => row.id)).toEqual(["ten", "edge"]);
  });

  it("starts the month at 1 January and leaves 31 December out", () => {
    const newYear = at("2027-01-01T00:30:00.000Z");
    expect(monthStartUtc(now).toISOString()).toBe(start.toISOString());
    expect(monthStartUtc(newYear).toISOString()).toBe("2027-01-01T00:00:00.000Z");
    const dashboard = buildDashboard(
      [
        member("dec", "Dec", {
          state: "expired",
          joinedAt: at("2026-12-31T23:59:59.000Z"),
          endsAt: at("2026-12-31T23:59:59.000Z"),
        }),
        member("jan", "Jan", {
          state: "active", joinedAt: at("2027-01-01T00:00:00.000Z"), endsAt: at("2028-01-01T00:00:00.000Z"),
        }),
      ],
      [{ personId: "dec", action: "suspend", at: at("2026-12-31T12:00:00.000Z") }],
      newYear,
    );
    expect(dashboard.joined.map((row) => row.member.id)).toEqual(["jan"]);
    expect(dashboard.left).toEqual([]);
  });

  it("sorts joined and left by date then name, and expiring by end date then name", () => {
    const same = at("2026-06-10T00:00:00.000Z");
    const dashboard = buildDashboard(
      [
        member("b", "Bea", { joinedAt: same, state: "active", endsAt: daysAfter(20) }),
        member("a", "Ana", { joinedAt: same, state: "active", endsAt: daysAfter(20) }),
        member("c", "Cio", { joinedAt: at("2026-06-02T00:00:00.000Z"), state: "active", endsAt: daysAfter(5) }),
        member("e", "Eve", { state: "expired", endsAt: same }),
        member("d", "Dan", { state: "suspended" }),
      ],
      [{ personId: "d", action: "suspend", at: same }],
      now,
    );
    expect(dashboard.joined.map((row) => row.member.fullName)).toEqual(["Cio", "Ana", "Bea"]);
    expect(dashboard.left.map((row) => row.member.fullName)).toEqual(["Dan", "Eve"]);
    expect(dashboard.expiringSoon.map((row) => row.fullName)).toEqual(["Cio", "Ana", "Bea"]);
  });
});

describe("yearly income (R16)", () => {
  it("starts the day after the same day a year ago, in UTC, so a renewal counts once", () => {
    expect(incomeSince(new Date("2026-12-19T23:30:00.000Z"))).toBe("2025-12-20");
    expect(incomeSince(new Date("2026-12-31T00:00:00.000Z"))).toBe("2026-01-01");
    // 29 February: 30 February of the year before rolls to 2 March.
    expect(incomeSince(new Date("2028-02-29T10:00:00.000Z"))).toBe("2027-03-02");
  });

  it("sums the payments per currency in cents, EUR first, waived payments counted", () => {
    const totals = sumIncome([
      { amount: 10, currency: "EUR" },
      { amount: "10.00", currency: "EUR" },
      { amount: 0, currency: "EUR" },
      { amount: 0.1, currency: "EUR" },
      { amount: 0.2, currency: "EUR" },
      { amount: 12.5, currency: "USD" },
      { amount: 8, currency: "CHF" },
    ]);
    expect(totals).toEqual([
      { currency: "EUR", cents: 2030, payments: 5 },
      { currency: "CHF", cents: 800, payments: 1 },
      { currency: "USD", cents: 1250, payments: 1 },
    ]);
    expect(formatMoney(totals[0]!)).toBe("€20.30");
    expect(sumIncome([])).toEqual([]);
  });
});
