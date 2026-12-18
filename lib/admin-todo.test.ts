import { describe, expect, it } from "vitest";
import type { MemberRow } from "./admin-members";
import {
  buildTodo,
  parseTodoKind,
  todoCsvHeader,
  todoCsvRows,
  todoFileName,
  type PendingRemoval,
  type TodoSection,
} from "./admin-todo";

const opened = new Date("2026-05-01T00:00:00.000Z");
const joined = new Date("2026-05-02T00:00:00.000Z");

type Flags = { wants?: boolean; inGroup?: boolean };

// Every member carries one entry per mailing list, as loadMembers returns.
function member(
  id: string,
  fullName: string,
  state: MemberRow["state"],
  over: { events?: Flags; jobs?: Flags } & Partial<MemberRow> = {},
): MemberRow {
  const { events, jobs, ...rest } = over;
  return {
    id,
    firstName: fullName,
    surname: "",
    fullName,
    emails: [`${id}@example.com`, `${id}.second@example.com`],
    whatsappNumber: null,
    localGroups: [],
    state,
    endsAt: null,
    joinedAt: null,
    lastPayment: null,
    lists: [
      { id: "list-events", name: "Events", wantsIt: events?.wants ?? false, inGroup: events?.inGroup ?? false },
      { id: "list-jobs", name: "Jobs", wantsIt: jobs?.wants ?? false, inGroup: jobs?.inGroup ?? false },
    ],
    whatsapp: { inviteOpenedAt: null, inCommunityAt: null },
    ...rest,
  };
}

function section(sections: TodoSection[], key: string): TodoSection {
  const found = sections.find((item) => item.key === key);
  if (!found) {
    throw new Error(`no section ${key}`);
  }
  return found;
}

function names(rows: { name: string }[]): string[] {
  return rows.map((row) => row.name);
}

describe("buildTodo, mailing lists (R18)", () => {
  const members = [
    member("ana", "Ana", "active", { events: { wants: true } }),
    member("bea", "Bea", "active", { events: { wants: true, inGroup: true } }),
    member("cio", "Cio", "active", { events: { inGroup: true } }),
    member("dan", "Dan", "expired", { events: { wants: true, inGroup: true } }),
    member("eva", "Eva", "suspended", { events: { wants: true, inGroup: true } }),
    member("fil", "Fil", "cancelled", { events: { inGroup: true } }),
    member("gil", "Gil", "expired", { events: { wants: true } }),
    member("hal", "Hal", "accepted", { events: { wants: true } }),
    member("ion", "Ion", "accepted", { jobs: { inGroup: true } }),
    member("jan", "Jan", "applied", { jobs: { wants: true, inGroup: true } }),
    member("kim", "Kim", "rejected", { jobs: { inGroup: true } }),
  ];
  const events = section(buildTodo(members, []), "list-events");

  it("has one section per mailing list, then WhatsApp", () => {
    expect(buildTodo(members, []).map((item) => [item.key, item.name, item.contactLabel])).toEqual([
      ["list-events", "Events", "email"],
      ["list-jobs", "Jobs", "email"],
      ["whatsapp", "WhatsApp community", "WhatsApp"],
    ]);
  });

  it("adds an active member who wants in and is not in, with the primary email", () => {
    expect(events.toAdd).toEqual([
      {
        key: "ana",
        personId: "ana",
        pendingId: null,
        name: "Ana",
        email: "ana@example.com",
        contact: "ana@example.com",
        reason: null,
      },
    ]);
  });

  it("removes whoever is in and is not active, or is active and no longer wants it", () => {
    expect(events.toRemove.map((row) => [row.name, row.reason])).toEqual([
      ["Cio", "no longer wants it"],
      ["Dan", "expired"],
      ["Eva", "suspended"],
      ["Fil", "cancelled"],
    ]);
  });

  it("leaves alone a member who is in and wants it, and anyone not active who is not in", () => {
    const listed = [...names(events.toAdd), ...names(events.toRemove)];
    expect(listed).not.toContain("Bea");
    expect(listed).not.toContain("Gil");
    expect(listed).not.toContain("Hal");
  });

  it("keeps the lists apart, and removes someone ticked in who never became a member", () => {
    const jobs = section(buildTodo(members, []), "list-jobs");
    expect(jobs.toAdd).toEqual([]);
    expect(jobs.toRemove.map((row) => [row.name, row.reason])).toEqual([
      ["Ion", "accepted"],
      ["Jan", "applied"],
      ["Kim", "rejected"],
    ]);
  });
});

describe("buildTodo, WhatsApp (R18)", () => {
  const members = [
    member("ana", "Ana", "active", {
      whatsappNumber: "+34600000001",
      whatsapp: { inviteOpenedAt: opened, inCommunityAt: null },
    }),
    member("bea", "Bea", "active", {
      whatsappNumber: "+34600000002",
      whatsapp: { inviteOpenedAt: opened, inCommunityAt: joined },
    }),
    member("cio", "Cio", "active", { whatsappNumber: "+34600000003" }),
    member("dan", "Dan", "expired", {
      whatsappNumber: "+34600000004",
      whatsapp: { inviteOpenedAt: opened, inCommunityAt: joined },
    }),
    member("eva", "Eva", "suspended", {
      whatsapp: { inviteOpenedAt: null, inCommunityAt: joined },
    }),
    member("fil", "Fil", "expired", {
      whatsappNumber: "+34600000006",
      whatsapp: { inviteOpenedAt: opened, inCommunityAt: null },
    }),
    member("gil", "Gil", "active", {
      whatsapp: { inviteOpenedAt: opened, inCommunityAt: null },
    }),
    member("hal", "Hal", "active", {
      whatsappNumber: "+34600000008",
      whatsapp: { inviteOpenedAt: null, inCommunityAt: joined },
    }),
  ];
  const whatsapp = section(buildTodo(members, []), "whatsapp");

  it("adds an active member who opened the invite and is not in, with the number", () => {
    expect(whatsapp.toAdd.map((row) => [row.name, row.contact])).toEqual([
      ["Ana", "+34600000001"],
      ["Gil", ""],
    ]);
  });

  it("removes whoever is in and is not active", () => {
    expect(whatsapp.toRemove.map((row) => [row.name, row.contact, row.reason])).toEqual([
      ["Dan", "+34600000004", "expired"],
      ["Eva", "", "suspended"],
    ]);
  });

  it("keeps an active member who is in, also one who never opened the invite here", () => {
    const listed = [...names(whatsapp.toAdd), ...names(whatsapp.toRemove)];
    expect(listed).not.toContain("Bea");
    expect(listed).not.toContain("Hal");
    expect(listed).not.toContain("Cio");
  });

  it("leaves a row with no number out of the CSV, and keeps it on the page", () => {
    expect(todoCsvRows(whatsapp.toAdd)).toEqual([["Ana", "+34600000001"]]);
    expect(todoCsvRows(whatsapp.toRemove)).toEqual([["Dan", "+34600000004"]]);
    expect(todoCsvHeader(whatsapp)).toEqual(["name", "WhatsApp"]);
  });
});

describe("buildTodo, deleted accounts (R13)", () => {
  const pending: PendingRemoval[] = [
    { id: "pending-1", listId: "list-events", contact: "gone@example.com" },
    { id: "pending-2", listId: null, contact: "+34600000009" },
  ];
  const members = [member("dan", "Dan", "expired", { events: { inGroup: true } })];
  const sections = buildTodo(members, pending);

  it("shows what a deleted account left under to remove, with no link to a person", () => {
    expect(section(sections, "list-events").toRemove).toEqual([
      expect.objectContaining({ name: "Dan", personId: "dan", pendingId: null, reason: "expired" }),
      {
        key: "pending-1",
        personId: null,
        pendingId: "pending-1",
        name: "Deleted member",
        email: null,
        contact: "gone@example.com",
        reason: "account deleted",
      },
    ]);
    expect(section(sections, "list-jobs").toRemove).toEqual([]);
    expect(section(sections, "whatsapp").toRemove).toEqual([
      expect.objectContaining({ pendingId: "pending-2", contact: "+34600000009" }),
    ]);
  });

  it("puts the deleted account in the CSV", () => {
    expect(todoCsvRows(section(sections, "list-events").toRemove)).toEqual([
      ["Dan", "dan@example.com"],
      ["Deleted member", "gone@example.com"],
    ]);
    expect(todoCsvHeader(section(sections, "list-events"))).toEqual(["name", "email"]);
  });
});

describe("the CSV address", () => {
  it("accepts only add and remove", () => {
    expect(parseTodoKind("add")).toBe("add");
    expect(parseTodoKind("remove")).toBe("remove");
    expect(parseTodoKind("delete")).toBeNull();
    expect(parseTodoKind(null)).toBeNull();
  });

  it("names the file after the list, the kind and the UTC day", () => {
    const now = new Date("2026-12-07T23:30:00.000Z");
    const [events, , whatsapp] = buildTodo([member("ana", "Ana", "active")], []);
    expect(todoFileName(events, "add", now)).toBe("ban-to-add-events-2026-12-07.csv");
    expect(todoFileName(whatsapp, "remove", now)).toBe(
      "ban-to-remove-whatsapp-community-2026-12-07.csv",
    );
    expect(todoFileName({ ...events, name: "Ştiri & Co." }, "add", now)).toBe(
      "ban-to-add-tiri-co-2026-12-07.csv",
    );
    expect(todoFileName({ ...events, name: "***" }, "add", now)).toBe("ban-to-add-list-2026-12-07.csv");
  });
});
