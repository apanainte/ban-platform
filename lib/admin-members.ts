import type { SupabaseClient } from "@supabase/supabase-js";
import { personState, type GateState, type KnownPlace } from "./person-state";

// One row per person for the members table (R17) and the active CSV (R20).
// The caller's client is used, so row-level security applies.

export type MemberList = {
  id: string;
  name: string;
  wantsIt: boolean;
  inGroup: boolean;
};

export type MemberPayment = {
  paidOn: string;
  amount: string;
  currency: string;
};

export type MemberWhatsapp = {
  inviteOpenedAt: Date | null;
  inCommunityAt: Date | null;
};

export type MemberRow = {
  id: string;
  firstName: string;
  surname: string;
  fullName: string;
  emails: string[];
  whatsappNumber: string | null;
  localGroups: string[];
  state: GateState;
  endsAt: Date | null;
  // The first membership start. Null when the person has never had one.
  joinedAt: Date | null;
  lastPayment: MemberPayment | null;
  lists: MemberList[];
  whatsapp: MemberWhatsapp;
};

export const memberStates = [
  "all",
  "applied",
  "accepted",
  "rejected",
  "active",
  "expired",
  "suspended",
  "cancelled",
] as const;

export type MemberStateFilter = (typeof memberStates)[number];
export type MemberSort = "soonest" | "latest";

export type MemberQuery = {
  q: string;
  state: MemberStateFilter;
  sort: MemberSort;
  page: number;
};

export const activeMemberHeader = ["first name", "surname", "email", "WhatsApp", "local groups", "end date"];

const peoplePageSize = 1000;

// applications, list_subscriptions and whatsapp each reference people twice,
// so the embed names the foreign key that points at this person.
const memberSelect = `
  id,
  first_name,
  surname,
  full_name,
  whatsapp_number,
  emails (address, is_primary),
  person_local_groups (local_groups (name)),
  memberships (id, status, started_at, ends_at),
  payments (id, paid_on, amount, currency),
  applications!applications_person_id_fkey (status),
  list_subscriptions!list_subscriptions_person_id_fkey (
    wants_it,
    in_group,
    mailing_lists (name)
  ),
  whatsapp!whatsapp_person_id_fkey (invite_opened_at, in_community_at)
`;

type EmailRow = { address: string; is_primary: boolean };
type GroupLink = { local_groups: { name: string } | { name: string }[] | null };
type MembershipRow = { id: string; status: string; started_at: string; ends_at: string | null };
type PaymentRow = { id: string; paid_on: string; amount: number | string; currency: string };
type ApplicationRow = { status: string };
type ListRow = {
  wants_it: boolean;
  in_group: boolean;
  mailing_lists: { name: string } | { name: string }[] | null;
};
type WhatsappRow = { invite_opened_at: string | null; in_community_at: string | null };

type RawPerson = {
  id: string;
  first_name: string;
  surname: string;
  full_name: string;
  whatsapp_number: string | null;
  emails: EmailRow[] | EmailRow | null;
  person_local_groups: GroupLink[] | GroupLink | null;
  memberships: MembershipRow[] | MembershipRow | null;
  payments: PaymentRow[] | PaymentRow | null;
  applications: ApplicationRow[] | ApplicationRow | null;
  list_subscriptions: ListRow[] | ListRow | null;
  whatsapp: WhatsappRow[] | WhatsappRow | null;
};

export function parseMemberQuery(params: {
  q?: string;
  state?: string;
  sort?: string;
  page?: string;
}): MemberQuery {
  const state = memberStates.find((item) => item === params.state) ?? "all";
  const page = /^[1-9]\d{0,5}$/.test(params.page ?? "") ? Number(params.page) : 1;
  return {
    q: params.q ?? "",
    state,
    sort: params.sort === "latest" ? "latest" : "soonest",
    page,
  };
}

// R30: the platform's word, with the board's next to it, as in the PRD
// ("Statuses", and accepted shown as payment pending, Andrei, 2026-12-18).
export const stateLabels: Record<GateState, string> = {
  applied: "applied (waiting for review)",
  accepted: "accepted (payment pending)",
  rejected: "rejected",
  active: "active (BAN: Active)",
  expired: "expired (BAN: Suspended, did not pay)",
  suspended: "suspended (BAN: Excluded)",
  cancelled: "cancelled (BAN: Resigned)",
};

// The colour of each state's chip, as in the board mock-up (ADR-027): green
// for members, yellow for a step still to take, red for suspended.
export type ChipTone = "blue" | "green" | "yellow" | "grey" | "red";

export const stateTones: Record<GateState, ChipTone> = {
  applied: "blue",
  accepted: "yellow",
  rejected: "grey",
  active: "green",
  expired: "yellow",
  suspended: "red",
  cancelled: "grey",
};

export const membersPageSize = 50;

// The list shows 50 people a page (R30). A page past the end shows the last.
export function pageOf<T>(rows: readonly T[], page: number): { rows: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(rows.length / membersPageSize));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * membersPageSize;
  return { rows: rows.slice(start, start + membersPageSize), page: current, pages };
}

// Search is a case-insensitive substring of the name or any email.
// End date sorts soonest or latest first. A person with no end date is last
// either way. The same end date then sorts by name.
export function filterMembers(
  members: readonly MemberRow[],
  query: Pick<MemberQuery, "q" | "state" | "sort">,
): MemberRow[] {
  const needle = query.q.trim().toLowerCase();
  return members
    .filter((member) => {
      if (query.state !== "all" && member.state !== query.state) {
        return false;
      }
      if (needle.length === 0) {
        return true;
      }
      if (member.fullName.toLowerCase().includes(needle)) {
        return true;
      }
      return member.emails.some((email) => email.toLowerCase().includes(needle));
    })
    .sort((a, b) => compareMembers(a, b, query.sort));
}

// The state chips above the members list (R30, mock-up step 4): how many
// people match the search in each state, so a chip shows what clicking it
// will list.
export function countByState(
  members: readonly MemberRow[],
  q: string,
): Record<MemberStateFilter, number> {
  const counts = Object.fromEntries(memberStates.map((state) => [state, 0])) as Record<
    MemberStateFilter,
    number
  >;
  for (const member of filterMembers(members, { q, state: "all", sort: "soonest" })) {
    counts.all += 1;
    counts[member.state] += 1;
  }
  return counts;
}

// A link to the members list, keeping the search and sort; page 1 unless
// a page is given.
export function membersHref(query: Omit<MemberQuery, "page">, page = 1): string {
  const params = new URLSearchParams({ q: query.q, state: query.state, sort: query.sort });
  if (page > 1) {
    params.set("page", String(page));
  }
  return `/admin/members?${params}`;
}

export function activeMemberRows(members: readonly MemberRow[]): string[][] {
  return members
    .filter((member) => member.state === "active")
    .sort((a, b) => byName(a, b))
    .map((member) => [
      member.firstName,
      member.surname,
      member.emails[0] ?? "",
      member.whatsappNumber ?? "",
      member.localGroups.join("; "),
      member.endsAt ? member.endsAt.toISOString().slice(0, 10) : "",
    ]);
}

export function activeMembersFileName(now: Date): string {
  return `ban-active-members-${now.toISOString().slice(0, 10)}.csv`;
}

// PostgREST returns at most 1000 rows. Read people in pages of that size,
// ordered by id, and stop when a page comes back short. Mailing list names
// are one read of the catalogue, not one read per person: a list with no
// subscription row still gets a column.
export async function loadMembers(supabase: SupabaseClient, now: Date): Promise<MemberRow[]> {
  const [lists, first] = await Promise.all([
    loadLists(supabase),
    loadPeoplePage(supabase, 0),
  ]);
  const people = [...first];
  for (let from = peoplePageSize, page = first; page.length === peoplePageSize; from += peoplePageSize) {
    page = await loadPeoplePage(supabase, from);
    people.push(...page);
  }
  return people.map((person) => toMember(person, lists, now));
}

type ListName = { id: string; name: string };

async function loadLists(supabase: SupabaseClient): Promise<ListName[]> {
  const { data, error } = await supabase.from("mailing_lists").select("id, name").order("name");
  if (error) {
    throw error;
  }
  return (data ?? []).map((row) => ({ id: row.id, name: row.name }));
}

async function loadPeoplePage(supabase: SupabaseClient, from: number): Promise<RawPerson[]> {
  const { data, error } = await supabase
    .from("people")
    .select(memberSelect)
    .order("id", { ascending: true })
    .range(from, from + peoplePageSize - 1);
  if (error) {
    throw error;
  }
  return (data ?? []) as unknown as RawPerson[];
}

function toMember(person: RawPerson, lists: readonly ListName[], now: Date): MemberRow {
  const membership = latestBy(many(person.memberships), (row) => row.started_at, (row) => row.id);
  const application = one(person.applications);
  const place: KnownPlace = {
    applicationStatus: knownApplication(application?.status),
    membershipStatus: knownMembership(membership?.status),
    membershipEnd: membership?.ends_at ? new Date(membership.ends_at) : null,
  };
  const view = personState(place, now);
  const payment = latestBy(many(person.payments), (row) => row.paid_on, (row) => row.id);
  const wanted = new Map<string, { wantsIt: boolean; inGroup: boolean }>();
  for (const row of many(person.list_subscriptions)) {
    const name = one(row.mailing_lists)?.name;
    if (name) {
      wanted.set(name, { wantsIt: row.wants_it === true, inGroup: row.in_group === true });
    }
  }
  const whatsapp = one(person.whatsapp);
  return {
    id: person.id,
    firstName: person.first_name,
    surname: person.surname,
    fullName: person.full_name,
    emails: orderedEmails(many(person.emails)),
    whatsappNumber: person.whatsapp_number,
    localGroups: many(person.person_local_groups)
      .map((link) => one(link.local_groups)?.name ?? null)
      .filter((name): name is string => name !== null)
      .sort((a, b) => a.localeCompare(b, "en")),
    state: view.state,
    endsAt: view.endsAt,
    joinedAt: earliestStart(many(person.memberships)),
    lastPayment: payment
      ? {
          paidOn: payment.paid_on.slice(0, 10),
          amount: Number(payment.amount).toFixed(2),
          currency: payment.currency,
        }
      : null,
    lists: lists.map(({ id, name }) => ({
      id,
      name,
      wantsIt: wanted.get(name)?.wantsIt ?? false,
      inGroup: wanted.get(name)?.inGroup ?? false,
    })),
    whatsapp: {
      inviteOpenedAt: whatsapp?.invite_opened_at ? new Date(whatsapp.invite_opened_at) : null,
      inCommunityAt: whatsapp?.in_community_at ? new Date(whatsapp.in_community_at) : null,
    },
  };
}

// Who joined is the first membership, not the latest one the table shows.
function earliestStart(rows: readonly MembershipRow[]): Date | null {
  let chosen: number | null = null;
  for (const row of rows) {
    const time = Date.parse(row.started_at);
    if (chosen === null || time < chosen) {
      chosen = time;
    }
  }
  return chosen === null ? null : new Date(chosen);
}

// Latest is the greatest started_at or paid_on, and then the greatest id.
function latestBy<T>(rows: readonly T[], at: (row: T) => string, id: (row: T) => string): T | null {
  let chosen: T | null = null;
  for (const row of rows) {
    if (chosen === null || isLater(at(row), id(row), at(chosen), id(chosen))) {
      chosen = row;
    }
  }
  return chosen;
}

function isLater(at: string, id: string, chosenAt: string, chosenId: string): boolean {
  const time = Date.parse(at);
  const chosenTime = Date.parse(chosenAt);
  if (time !== chosenTime) {
    return time > chosenTime;
  }
  return id > chosenId;
}

function orderedEmails(rows: readonly EmailRow[]): string[] {
  return [...rows]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.address.localeCompare(b.address))
    .map((row) => row.address);
}

function knownApplication(status: string | undefined): KnownPlace["applicationStatus"] {
  if (status === "applied" || status === "accepted" || status === "rejected") {
    return status;
  }
  return null;
}

function knownMembership(status: string | undefined): KnownPlace["membershipStatus"] {
  if (status === "member" || status === "suspended" || status === "cancelled") {
    return status;
  }
  return null;
}

function many<T>(value: T | readonly T[] | null | undefined): T[] {
  if (value == null) {
    return [];
  }
  // A to-one embed is an object. A to-many embed is an array. T itself is
  // never an array here, so the check is the shape PostgREST sent.
  const rows = Array.isArray(value) ? value : [value];
  return rows as T[];
}

function one<T>(value: T | readonly T[] | null | undefined): T | null {
  return many(value)[0] ?? null;
}

function compareMembers(a: MemberRow, b: MemberRow, sort: MemberSort): number {
  if (a.endsAt === null || b.endsAt === null) {
    if (a.endsAt === null && b.endsAt === null) {
      return byName(a, b);
    }
    return a.endsAt === null ? 1 : -1;
  }
  const diff = a.endsAt.getTime() - b.endsAt.getTime();
  if (diff !== 0) {
    return sort === "soonest" ? diff : -diff;
  }
  return byName(a, b);
}

function byName(a: MemberRow, b: MemberRow): number {
  return a.fullName.localeCompare(b.fullName, "en") || a.id.localeCompare(b.id);
}
