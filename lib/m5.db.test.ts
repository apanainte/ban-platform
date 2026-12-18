import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadMembers, type MemberRow } from "./admin-members";
import {
  anonClient,
  deleteSessionAuthUsersSql,
  execute,
  loadLocalEnv,
  secretClient,
  signIn,
} from "./db-test-helpers";

// M5 part 1: the members loader (R17). Synthetic people 961 to 966.
// 967 to 969 stay free. The seed admin (person 1) is only a reviewer.
const now = new Date("2026-06-15T12:00:00.000Z");
const reviewer = pid(1);
const active = pid(961);
const expired = pid(962);
const suspended = pid(963);
const accepted = pid(964);
const cancelled = pid(965);
const admin = pid(966);
const people = [active, expired, suspended, accepted, cancelled, admin];
const paymentIds = [961, 962, 963, 964, 965, 966].map(pay);

function pid(n: number): string {
  return `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

function mid(n: number): string {
  return `30000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

function pay(n: number): string {
  return `40000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

function sqlList(ids: readonly string[]): string {
  return ids.map((id) => `'${id}'`).join(", ");
}

function cleanUp(): void {
  const ids = sqlList(people);
  execute(`
    delete from public.audit_log where actor_id in (${ids}) or target_person_id in (${ids});
    delete from public.payments where person_id in (${ids}) or id in (${sqlList(paymentIds)});
    ${deleteSessionAuthUsersSql(ids)}
    delete from public.people where id in (${ids});
    delete from auth.users where email like 'synthetic.m5.%@example.com';
  `);
}

describe("loadMembers (M5 part 1)", () => {
  let adminSession: SupabaseClient;
  let memberSession: SupabaseClient;

  beforeAll(async () => {
    loadLocalEnv();
    cleanUp();
    execute(`
      insert into public.people (id, first_name, surname, whatsapp_number, best_alumnus)
      values
        ('${active}', 'Synthetic', 'M5 Active', '+34600000961', true),
        ('${expired}', 'Synthetic', 'M5 Expired', '+34600000962', true),
        ('${suspended}', 'Synthetic', 'M5 Suspended', '+34600000963', true),
        ('${accepted}', 'Synthetic', 'M5 Accepted', '+34600000964', true),
        ('${cancelled}', 'Synthetic', 'M5 Cancelled', '+34600000965', true),
        ('${admin}', 'Synthetic', 'M5 Admin', '+34600000966', true);
      insert into public.emails (person_id, address, kind, is_primary)
      values
        ('${active}', 'synthetic.m5.active@example.com', 'personal', true),
        ('${active}', 'synthetic.m5.active@bestalumni.net', 'ban', false),
        ('${expired}', 'synthetic.m5.expired@example.com', 'personal', true),
        ('${suspended}', 'synthetic.m5.suspended@example.com', 'personal', true),
        ('${accepted}', 'synthetic.m5.accepted@example.com', 'personal', true),
        ('${cancelled}', 'synthetic.m5.cancelled@example.com', 'personal', true),
        ('${admin}', 'synthetic.m5.admin@example.com', 'personal', true);
      insert into public.roles (person_id, role) values ('${admin}', 'admin');
      insert into public.applications (person_id, applied_at, status, reviewed_by, reviewed_at)
      values
        ('${active}', '2025-12-01T00:00:00Z', 'accepted', '${reviewer}', '2025-12-02T00:00:00Z'),
        ('${expired}', '2025-12-01T00:00:00Z', 'accepted', '${reviewer}', '2025-12-02T00:00:00Z'),
        ('${suspended}', '2025-12-01T00:00:00Z', 'accepted', '${reviewer}', '2025-12-02T00:00:00Z'),
        ('${accepted}', '2026-05-01T00:00:00Z', 'accepted', '${reviewer}', '2026-05-02T00:00:00Z'),
        ('${cancelled}', '2025-12-01T00:00:00Z', 'accepted', '${reviewer}', '2025-12-02T00:00:00Z'),
        ('${admin}', '2026-05-01T00:00:00Z', 'applied', null, null);
      insert into public.memberships (id, person_id, status, started_at, ends_at, source, note)
      values
        ('${mid(961)}', '${active}', 'suspended', '2026-01-01T00:00:00Z', '2027-01-01T00:00:00Z', 'manual', 'Earlier membership. Synthetic note.'),
        ('${mid(962)}', '${active}', 'member', '2026-01-01T00:00:00Z', '2027-06-15T00:00:00Z', 'manual', 'Current membership. Synthetic note.'),
        ('${mid(963)}', '${expired}', 'member', '2024-01-01T00:00:00Z', '2026-01-01T00:00:00Z', 'manual', 'Expired membership. Synthetic note.'),
        ('${mid(964)}', '${suspended}', 'suspended', '2025-01-01T00:00:00Z', '2027-01-01T00:00:00Z', 'manual', 'Suspended membership. Synthetic note.'),
        ('${mid(965)}', '${cancelled}', 'cancelled', '2023-01-01T00:00:00Z', '2026-12-01T00:00:00Z', 'manual', 'Cancelled membership. Synthetic note.');
      insert into public.payments (id, person_id, method, amount, currency, paid_on)
      values
        ('${pay(961)}', '${active}', 'manual', 9.79, 'EUR', '2026-01-15'),
        ('${pay(962)}', '${active}', 'manual', 20.00, 'EUR', '2026-06-01'),
        ('${pay(963)}', '${expired}', 'manual', 10.00, 'EUR', '2024-05-01'),
        ('${pay(964)}', '${expired}', 'manual', 15.50, 'EUR', '2024-05-01'),
        ('${pay(965)}', '${suspended}', 'manual', 10.00, 'EUR', '2025-07-01'),
        ('${pay(966)}', '${cancelled}', 'manual', 8.00, 'EUR', '2025-08-08');
      insert into public.person_local_groups (person_id, local_group_id)
      select '${active}', id from public.local_groups where name in ('Lisbon', 'Madrid');
      insert into public.person_local_groups (person_id, local_group_id)
      select '${expired}', id from public.local_groups where name = 'Rome';
      insert into public.list_subscriptions
        (person_id, mailing_list_id, wants_it, in_group, wanted_at, in_group_at, ticked_by)
      select '${active}', id, true, true, '2026-02-01T00:00:00Z', '2026-02-03T00:00:00Z', '${reviewer}'
      from public.mailing_lists where name = 'Announcements';
      insert into public.list_subscriptions
        (person_id, mailing_list_id, wants_it, in_group, wanted_at, in_group_at, ticked_by)
      select '${active}', id, true, false, '2026-02-02T00:00:00Z', null, null
      from public.mailing_lists where name = 'Events';
      insert into public.list_subscriptions
        (person_id, mailing_list_id, wants_it, in_group, wanted_at, in_group_at, ticked_by)
      select '${expired}', id, true, false, '2026-01-02T00:00:00Z', null, null
      from public.mailing_lists where name = 'Jobs';
      insert into public.list_subscriptions
        (person_id, mailing_list_id, wants_it, in_group, wanted_at, in_group_at, ticked_by)
      select '${suspended}', id, true, true, '2026-03-01T00:00:00Z', '2026-03-02T00:00:00Z', '${reviewer}'
      from public.mailing_lists where name = 'Events';
      insert into public.list_subscriptions
        (person_id, mailing_list_id, wants_it, in_group, wanted_at, in_group_at, ticked_by)
      select '${cancelled}', id, true, false, '2026-04-01T00:00:00Z', null, null
      from public.mailing_lists where name = 'Announcements';
      insert into public.whatsapp (person_id, invite_opened_at, in_community_at, ticked_by)
      values
        ('${active}', '2026-02-10T00:00:00Z', '2026-02-11T00:00:00Z', '${reviewer}'),
        ('${expired}', '2026-03-01T00:00:00Z', null, null),
        ('${cancelled}', '2026-04-01T00:00:00Z', '2026-04-02T00:00:00Z', '${reviewer}');
    `);
    const secret = secretClient();
    adminSession = (await signIn(secret, "synthetic.m5.admin@example.com", admin)).session;
    memberSession = (await signIn(secret, "synthetic.m5.active@example.com", active)).session;
  });

  afterAll(() => {
    cleanUp();
  });

  it("reads state, end date, last payment, lists and WhatsApp for an admin", async () => {
    const rows = await loadMembers(adminSession, now);
    const found = new Map(rows.map((row) => [row.id, row]));

    expect(found.get(active)).toMatchObject({
      fullName: "Synthetic M5 Active",
      emails: ["synthetic.m5.active@example.com", "synthetic.m5.active@bestalumni.net"],
      whatsappNumber: "+34600000961",
      localGroups: ["Lisbon", "Madrid"],
      state: "active",
      endsAt: new Date("2027-06-15T00:00:00.000Z"),
      lastPayment: { paidOn: "2026-06-01", amount: "20.00", currency: "EUR" },
      lists: seedLists({ Announcements: [true, true], Events: [true, false], Jobs: [false, false] }),
      whatsapp: {
        inviteOpenedAt: new Date("2026-02-10T00:00:00.000Z"),
        inCommunityAt: new Date("2026-02-11T00:00:00.000Z"),
      },
    });
    expect(found.get(expired)).toMatchObject({
      state: "expired",
      endsAt: new Date("2026-01-01T00:00:00.000Z"),
      localGroups: ["Rome"],
      lastPayment: { paidOn: "2024-05-01", amount: "15.50", currency: "EUR" },
      lists: seedLists({ Announcements: [false, false], Events: [false, false], Jobs: [true, false] }),
      whatsapp: {
        inviteOpenedAt: new Date("2026-03-01T00:00:00.000Z"),
        inCommunityAt: null,
      },
    });
    expect(found.get(suspended)).toMatchObject({
      state: "suspended",
      endsAt: new Date("2027-01-01T00:00:00.000Z"),
      lastPayment: { paidOn: "2025-07-01", amount: "10.00", currency: "EUR" },
      lists: seedLists({ Announcements: [false, false], Events: [true, true], Jobs: [false, false] }),
      whatsapp: { inviteOpenedAt: null, inCommunityAt: null },
    });
    expect(found.get(accepted)).toMatchObject({
      state: "accepted",
      endsAt: null,
      lastPayment: null,
      localGroups: [],
      lists: seedLists({ Announcements: [false, false], Events: [false, false], Jobs: [false, false] }),
      whatsapp: { inviteOpenedAt: null, inCommunityAt: null },
    });
    expect(found.get(cancelled)).toMatchObject({
      state: "cancelled",
      endsAt: new Date("2026-12-01T00:00:00.000Z"),
      lastPayment: { paidOn: "2025-08-08", amount: "8.00", currency: "EUR" },
      lists: seedLists({ Announcements: [true, false], Events: [false, false], Jobs: [false, false] }),
      whatsapp: {
        inviteOpenedAt: new Date("2026-04-01T00:00:00.000Z"),
        inCommunityAt: new Date("2026-04-02T00:00:00.000Z"),
      },
    });
  });

  it("returns only the signed-in member, and nothing when signed out", async () => {
    const own = await loadMembers(memberSession, now);
    expect(own.map((row) => row.id)).toEqual([active]);
    expect(own[0]).toMatchObject({
      state: "active",
      lastPayment: { paidOn: "2026-06-01", amount: "20.00", currency: "EUR" },
    });
    expect(await loadMembers(anonClient(), now)).toEqual([]);
  });
});

function seedLists(
  flags: Record<string, [boolean, boolean]>,
): Omit<MemberRow["lists"][number], "id">[] {
  return Object.entries(flags).map(([name, [wantsIt, inGroup]]) => ({ name, wantsIt, inGroup }));
}
