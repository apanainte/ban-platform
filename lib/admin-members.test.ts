import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import {
  activeMemberHeader,
  activeMemberRows,
  activeMembersFileName,
  countByState,
  filterMembers,
  loadMembers,
  membersHref,
  pageOf,
  parseMemberQuery,
  stateLabels,
  stateTones,
  type MemberRow,
} from "./admin-members";

const june = new Date("2026-06-01T00:00:00.000Z");
const july = new Date("2026-07-01T00:00:00.000Z");
const now = new Date("2026-06-15T12:00:00.000Z");

function sample(id: string, fullName: string, over: Partial<MemberRow> = {}): MemberRow {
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

const ana = sample("a", "Ana", {
  state: "active",
  endsAt: june,
  emails: ["ana@example.com", "other@example.com"],
  whatsappNumber: "+34600000001",
});
const bea = sample("b", "Bea", { state: "expired", endsAt: july });
const cio = sample("c", "Cio", { state: "accepted", emails: ["cio@example.com"] });

describe("filterMembers", () => {
  it("searches the name and any email, ignoring case", () => {
    const all = { q: "", state: "all" as const, sort: "soonest" as const };
    expect(filterMembers([ana, bea, cio], { ...all, q: "ANA" }).map((row) => row.id)).toEqual(["a"]);
    expect(filterMembers([ana, bea, cio], { ...all, q: "other@" }).map((row) => row.id)).toEqual(["a"]);
    expect(filterMembers([ana, bea, cio], { ...all, q: "+346" })).toEqual([]);
    expect(filterMembers([ana, bea], { ...all, q: "  " }).map((row) => row.id)).toEqual(["a", "b"]);
  });

  it("filters by state", () => {
    const shown = filterMembers([ana, bea, cio], { q: "", state: "active", sort: "soonest" });
    expect(shown.map((row) => row.id)).toEqual(["a"]);
  });

  it("sorts by end date and keeps people with no end date last", () => {
    const rows = [cio, bea, ana];
    expect(filterMembers(rows, { q: "", state: "all", sort: "soonest" }).map((row) => row.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(filterMembers(rows, { q: "", state: "all", sort: "latest" }).map((row) => row.id)).toEqual([
      "b",
      "a",
      "c",
    ]);
    const sameDay = sample("d", "Dita", { state: "active", endsAt: june });
    expect(filterMembers([sameDay, ana], { q: "", state: "all", sort: "latest" }).map((row) => row.fullName)).toEqual([
      "Ana",
      "Dita",
    ]);
    expect(rows.map((row) => row.id)).toEqual(["c", "b", "a"]);
  });
});

describe("countByState (state chips)", () => {
  it("counts every state, all included, among the people the search matches", () => {
    const counts = countByState([ana, bea, cio], "");
    expect(counts).toEqual({
      all: 3,
      applied: 0,
      accepted: 1,
      rejected: 0,
      active: 1,
      expired: 1,
      suspended: 0,
      cancelled: 0,
    });
    expect(countByState([ana, bea, cio], "example.com")).toMatchObject({ all: 2, active: 1, accepted: 1, expired: 0 });
  });

  it("gives each chip the number its list shows", () => {
    const members = [ana, bea, cio];
    const counts = countByState(members, "");
    for (const state of ["active", "expired", "accepted"] as const) {
      expect(filterMembers(members, { q: "", state, sort: "soonest" })).toHaveLength(counts[state]);
    }
  });
});

describe("membersHref", () => {
  it("keeps the search and sort, and adds the page only after page 1", () => {
    const query = { q: "ana", state: "active" as const, sort: "latest" as const };
    expect(membersHref(query)).toBe("/admin/members?q=ana&state=active&sort=latest");
    expect(membersHref(query, 2)).toBe("/admin/members?q=ana&state=active&sort=latest&page=2");
  });
});

describe("parseMemberQuery", () => {
  it("defaults an unknown state and sort", () => {
    expect(parseMemberQuery({})).toEqual({ q: "", state: "all", sort: "soonest", page: 1 });
    expect(parseMemberQuery({ q: "ana", state: "active", sort: "latest", page: "3" })).toEqual({
      q: "ana",
      state: "active",
      sort: "latest",
      page: 3,
    });
    expect(parseMemberQuery({ state: "nope", sort: "sideways", page: "-1" })).toEqual({
      q: "",
      state: "all",
      sort: "soonest",
      page: 1,
    });
    expect(parseMemberQuery({ page: "0" }).page).toBe(1);
    expect(parseMemberQuery({ page: "2x" }).page).toBe(1);
  });
});

describe("members list pages (R30)", () => {
  const many = Array.from({ length: 500 }, (_, index) => index);

  it("shows 50 people a page", () => {
    expect(pageOf(many, 1)).toMatchObject({ page: 1, pages: 10 });
    expect(pageOf(many, 1).rows).toHaveLength(50);
    expect(pageOf(many, 2).rows[0]).toBe(50);
    expect(pageOf(many, 10).rows.at(-1)).toBe(499);
  });

  it("shows the last page for a page past the end, and one empty page for nobody", () => {
    expect(pageOf(many, 99)).toMatchObject({ page: 10, pages: 10 });
    expect(pageOf([], 3)).toEqual({ rows: [], page: 1, pages: 1 });
  });

  it("names each state with the board word next to the platform word", () => {
    expect(stateLabels.accepted).toBe("accepted (payment pending)");
    expect(Object.keys(stateLabels).sort()).toEqual(
      ["accepted", "active", "applied", "cancelled", "expired", "rejected", "suspended"],
    );
  });

  it("gives every state a chip colour, green only for active members", () => {
    expect(Object.keys(stateTones).sort()).toEqual(Object.keys(stateLabels).sort());
    expect(Object.entries(stateTones).filter(([, tone]) => tone === "green")).toEqual([["active", "green"]]);
  });
});

describe("active members CSV rows", () => {
  it("keeps active people, sorted by name, with the primary email and groups", () => {
    const rows = activeMemberRows([
      bea,
      sample("c2", "Cia", {
        surname: "Synthetic",
        fullName: "Cia Synthetic",
        state: "active",
        emails: ["cia@example.com", "second@example.com"],
        whatsappNumber: "+34600000002",
        localGroups: ["Lisbon", "Madrid"],
        endsAt: new Date("2027-01-02T00:00:00.000Z"),
      }),
      ana,
    ]);
    expect(activeMemberHeader).toEqual(["first name", "surname", "email", "WhatsApp", "local groups", "end date"]);
    expect(rows).toEqual([
      ["Ana", "", "ana@example.com", "+34600000001", "", "2026-06-01"],
      ["Cia", "Synthetic", "cia@example.com", "+34600000002", "Lisbon; Madrid", "2027-01-02"],
    ]);
    expect(activeMembersFileName(new Date("2026-06-15T23:30:00.000Z"))).toBe(
      "ban-active-members-2026-06-15.csv",
    );
  });
});

describe("loadMembers", () => {
  it("maps the embedded row and pages past 1000 people", async () => {
    const rich = {
      id: "p0000",
      first_name: "Synthetic",
      surname: "Rich",
      full_name: "Synthetic Rich",
      whatsapp_number: "+34600000961",
      emails: [
        { address: "second@example.com", is_primary: false },
        { address: "first@example.com", is_primary: true },
      ],
      person_local_groups: [{ local_groups: { name: "Madrid" } }, { local_groups: { name: "Lisbon" } }],
      memberships: [
        {
          id: "mem-1",
          status: "suspended",
          started_at: "2025-03-01T00:00:00.000Z",
          ends_at: "2027-01-01T00:00:00.000Z",
        },
        {
          id: "mem-2",
          status: "member",
          started_at: "2026-01-01T00:00:00.000Z",
          ends_at: "2027-06-15T00:00:00.000Z",
        },
      ],
      payments: [
        { id: "pay-z", paid_on: "2025-01-01", amount: "99.00", currency: "EUR" },
        { id: "pay-a", paid_on: "2026-06-01", amount: "10.00", currency: "EUR" },
        { id: "pay-b", paid_on: "2026-06-01", amount: 20, currency: "EUR" },
      ],
      applications: { status: "accepted" },
      list_subscriptions: [
        {
          wants_it: true,
          in_group: true,
          mailing_lists: { name: "Announcements" },
        },
      ],
      whatsapp: { invite_opened_at: "2026-02-10T00:00:00.000Z", in_community_at: null },
    };
    const accepted = {
      id: "p0001",
      first_name: "Synthetic",
      surname: "Accepted",
      full_name: "Synthetic Accepted",
      whatsapp_number: null,
      emails: [],
      person_local_groups: [],
      memberships: [],
      payments: [],
      applications: { status: "accepted" },
      list_subscriptions: [],
      whatsapp: null,
    };
    const rest = Array.from({ length: 1000 }, (_, index) => ({
      id: `p${String(index + 2).padStart(4, "0")}`,
      first_name: "Synthetic",
      surname: "Extra",
      full_name: "Synthetic Extra",
      whatsapp_number: null,
      emails: [],
      person_local_groups: [],
      memberships: [],
      payments: [],
      applications: { status: "applied" },
      list_subscriptions: [],
      whatsapp: null,
    }));
    const { client, ranges, orders } = fake([rich, accepted, ...rest], [
      { id: "list-a", name: "Announcements" },
      { id: "list-e", name: "Events" },
    ]);

    const rows = await loadMembers(client, now);

    expect(orders).toEqual(["name", "id", "id"]);
    expect(ranges).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
    expect(rows).toHaveLength(1002);
    expect(rows[0]).toMatchObject({
      id: "p0000",
      firstName: "Synthetic",
      surname: "Rich",
      fullName: "Synthetic Rich",
      emails: ["first@example.com", "second@example.com"],
      whatsappNumber: "+34600000961",
      localGroups: ["Lisbon", "Madrid"],
      state: "active",
      endsAt: new Date("2027-06-15T00:00:00.000Z"),
      joinedAt: new Date("2025-03-01T00:00:00.000Z"),
      lastPayment: { paidOn: "2026-06-01", amount: "20.00", currency: "EUR" },
      lists: [
        { id: "list-a", name: "Announcements", wantsIt: true, inGroup: true },
        { id: "list-e", name: "Events", wantsIt: false, inGroup: false },
      ],
      whatsapp: {
        inviteOpenedAt: new Date("2026-02-10T00:00:00.000Z"),
        inCommunityAt: null,
      },
    });
    expect(rows[1]).toMatchObject({
      id: "p0001",
      state: "accepted",
      endsAt: null,
      joinedAt: null,
      lastPayment: null,
      emails: [],
    });
    expect(rows[1001]).toMatchObject({ id: "p1001", state: "applied" });
  });
});

function fake(people: unknown[], lists: { id: string; name: string }[]) {
  const ranges: Array<[number, number]> = [];
  const orders: string[] = [];
  const client = {
    from(table: string) {
      if (table === "mailing_lists") {
        const query = {
          select() {
            return query;
          },
          order(column: string) {
            orders.push(column);
            return Promise.resolve({ data: lists, error: null });
          },
        };
        return query;
      }
      const query = {
        select() {
          return query;
        },
        order(column: string) {
          orders.push(column);
          return query;
        },
        range(from: number, to: number) {
          ranges.push([from, to]);
          return Promise.resolve({ data: people.slice(from, to + 1), error: null });
        },
      };
      return query;
    },
  };
  return { client: client as unknown as SupabaseClient, ranges, orders };
}
