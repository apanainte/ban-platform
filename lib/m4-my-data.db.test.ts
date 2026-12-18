import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  anonClient,
  deleteSessionAuthUsersSql,
  execute,
  loadLocalEnv,
  secretClient,
  signIn,
} from "./db-test-helpers";
import { verificationStripe } from "./stripe";
import { handleStripeWebhook } from "./stripe-webhook";

// M4 part 2: My data (R13). Synthetic people 951 to 955; 959 is never stored.
const leaver = "20000000-0000-4000-8000-000000000951";
const other = "20000000-0000-4000-8000-000000000952";
const expired = "20000000-0000-4000-8000-000000000953";
const admin = "20000000-0000-4000-8000-000000000954";
const bare = "20000000-0000-4000-8000-000000000955";
const unknown = "20000000-0000-4000-8000-000000000959";
const reviewer = "20000000-0000-4000-8000-000000000001";
const one = "synthetic.m4d.one@example.com";
const two = "synthetic.m4d.two@example.com";
const otherEmail = "synthetic.m4d.other@example.com";
const expiredEmail = "synthetic.m4d.expired@example.com";
const adminEmail = "synthetic.m4d.admin@example.com";
const bareEmail = "synthetic.m4d.bare@example.com";
const people = [leaver, other, expired, admin, bare].map((id) => `'${id}'`).join(", ");
const webhookSecret = ["whsec", "m4d", "local"].join("_");
const leaverNumber = "+34600000051";

function cleanUp(): void {
  execute(`
    delete from public.stripe_events where id like 'evt_m4d_%';
    delete from public.payments where person_id in (${people}) or stripe_invoice_id like 'in_m4d_%';
    delete from public.outbox where person_id in (${people}) or to_address like 'synthetic.m4d.%';
    delete from public.audit_log where target_person_id in (${people}) or actor_id in (${people});
    delete from public.pending_removals
    where contact like 'synthetic.m4d.%' or contact = '${leaverNumber}';
    ${deleteSessionAuthUsersSql(`${people}, '${unknown}'`)}
    delete from public.people where id in (${people}, '${unknown}');
    delete from auth.users where email like 'synthetic.m4d.%@example.com';
  `);
}

function event(id: string, type: string, object: Record<string, unknown>) {
  return { id, object: "event", type, livemode: false, data: { object } };
}

function invoice(id: string, personId: string) {
  const at = Date.parse("2028-01-15T00:00:00.000Z") / 1000;
  return {
    id,
    object: "invoice",
    customer: "cus_m4d",
    currency: "eur",
    amount_paid: 1000,
    status_transitions: { paid_at: at },
    period_end: at,
    parent: {
      type: "subscription_details",
      subscription_details: { subscription: "sub_m4d", metadata: { person_id: personId } },
    },
    lines: { data: [{ period: { end: at }, metadata: { person_id: personId } }] },
  };
}

describe("my data and account deletion (M4 part 2)", () => {
  let secret: SupabaseClient;
  let session: SupabaseClient;
  let adminSession: SupabaseClient;
  let userIds: string[];
  let otherBefore: unknown;

  beforeAll(async () => {
    loadLocalEnv();
    cleanUp();
    execute(`
      insert into public.people (
        id, first_name, surname, whatsapp_number, linkedin_url, private_area_url, best_alumnus,
        connection_note, member_number, stripe_customer_id, comments
      ) values
        ('${leaver}', 'Synthetic', 'M4D Leaver', '${leaverNumber}',
          'https://www.linkedin.com/in/synthetic-m4d', 'https://example.com/private/m4d', false,
          'Synthetic friend of BEST', 951, 'cus_m4d_person', 'Synthetic comment'),
        ('${other}', 'Synthetic', 'M4D Other', '+34600000052', null, null, true, null, 952, null, null),
        ('${expired}', 'Synthetic', 'M4D Expired', '+34600000053', null, null, true, null, 953, null, null),
        ('${admin}', 'Synthetic', 'M4D Admin', '+34600000054', null, null, true, null, 954, null, null),
        ('${bare}', 'Synthetic', 'M4D Bare', null, null, null, true, null, 955, null, null);
      update public.people
      set location_city = 'Synthetic City', location_country = 'Synthetic Country', birth_day = 7, birth_month = 3
      where id = '${leaver}';
      insert into public.roles (person_id, role) values ('${admin}', 'admin');
      insert into public.emails (person_id, address, kind, is_primary) values
        ('${leaver}', '${one}', 'personal', true),
        ('${leaver}', '${two}', 'personal', false),
        ('${other}', '${otherEmail}', 'personal', true),
        ('${expired}', '${expiredEmail}', 'personal', true),
        ('${admin}', '${adminEmail}', 'personal', true),
        ('${bare}', '${bareEmail}', 'personal', true);
      insert into public.applications (person_id, applied_at, status, reviewed_by, reviewed_at)
      values ('${leaver}', now() - interval '3 years', 'accepted', '${reviewer}', now() - interval '3 years');
      insert into public.memberships (
        person_id, status, started_at, ends_at, source, note,
        stripe_customer_id, stripe_subscription_id, pending_cancel_subscription_id
      ) values
        ('${leaver}', 'member', now() - interval '3 years', now() - interval '2 years', 'manual',
          'paid by bank', null, null, null),
        ('${leaver}', 'member', now() - interval '1 month', now() + interval '11 months', 'stripe',
          null, 'cus_m4d', 'sub_m4d', 'sub_m4d_old'),
        ('${other}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'm4d', null, null, null),
        ('${expired}', 'member', now() - interval '13 months', now() - interval '1 day', 'manual', 'm4d', null, null, null),
        ('${admin}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'm4d', null, null, null),
        ('${bare}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'm4d', null, null, null);
      insert into public.payments (person_id, method, amount, currency, paid_on, stripe_invoice_id, bank_reference)
      values
        ('${leaver}', 'bank_transfer', 10, 'EUR', '2023-12-01', null, 'SYNTHETIC PAYER NAME'),
        ('${leaver}', 'stripe', 10, 'EUR', '2026-11-06', 'in_m4d_paid', null),
        ('${other}', 'bank_transfer', 10, 'EUR', '2026-11-06', null, 'SYNTHETIC OTHER PAYER');
      insert into public.person_local_groups (person_id, local_group_id)
      select p, id from public.local_groups, unnest(array['${leaver}'::uuid, '${other}'::uuid]) as p
      where name = 'Athens';
      insert into public.consents (person_id, statement, text_version, agreed_at) values
        ('${leaver}', 'Synthetic consent', '2026-12', now() - interval '3 years'),
        ('${other}', 'Synthetic consent', '2026-12', now() - interval '1 month');
      insert into public.list_subscriptions (person_id, mailing_list_id, wants_it, in_group, wanted_at)
      select p, id, true, false, now() from public.mailing_lists,
        unnest(array['${leaver}'::uuid, '${other}'::uuid]) as p
      where name = 'Announcements';
      insert into public.whatsapp (person_id, invite_opened_at) values
        ('${leaver}', now()), ('${other}', now());
      update public.list_subscriptions
      set in_group = true, in_group_at = now(), ticked_by = '${reviewer}'
      where person_id = '${leaver}';
      update public.whatsapp
      set in_community_at = now(), ticked_by = '${reviewer}'
      where person_id = '${leaver}';
      insert into public.list_subscriptions
        (person_id, mailing_list_id, wants_it, in_group, wanted_at, in_group_at, ticked_by)
      select '${bare}', id, true, true, now(), now(), '${reviewer}'
      from public.mailing_lists where name = 'Announcements';
      insert into public.whatsapp (person_id, in_community_at, ticked_by)
      values ('${bare}', now(), '${reviewer}');
      insert into public.outbox (person_id, to_address, template, subject, body) values
        ('${leaver}', '${one}', 'welcome', 'Synthetic welcome', 'Synthetic body for the leaver'),
        (null, '${two}', 'already_applied', 'Synthetic note', 'Synthetic body to the second address'),
        ('${other}', '${otherEmail}', 'welcome', 'Synthetic welcome', 'Synthetic body for the other');
      insert into public.audit_log (actor_id, action, target_person_id, details) values
        ('${reviewer}', 'set_end_date', '${leaver}', 'synthetic details about the leaver'),
        ('${reviewer}', 'set_end_date', '${other}', 'synthetic details about the other');
    `);
    secret = secretClient();
    const first = await signIn(secret, one, leaver);
    const second = await signIn(secret, two, leaver);
    session = first.session;
    adminSession = (await signIn(secret, adminEmail, admin)).session;
    userIds = [first.userId, second.userId];
    otherBefore = await snapshot(other);
  });

  afterAll(() => {
    cleanUp();
  });

  async function rows(table: string, column: string, value: string) {
    const { data, error } = await secret.from(table).select("*").eq(column, value);
    if (error) {
      throw error;
    }
    return data ?? [];
  }

  async function snapshot(personId: string) {
    const tables = [
      "emails",
      "person_local_groups",
      "consents",
      "list_subscriptions",
      "whatsapp",
      "outbox",
      "memberships",
      "payments",
      "person_auth_users",
    ];
    const result: Record<string, unknown> = {
      people: await rows("people", "id", personId),
      audit_log: await rows("audit_log", "target_person_id", personId),
    };
    for (const table of tables) {
      result[table] = await rows(table, "person_id", personId);
    }
    return result;
  }

  // What the leaver left to remove: one row per contact of theirs.
  async function leftToRemove() {
    const { data, error } = await secret
      .from("pending_removals")
      .select("id, mailing_list_id, contact")
      .in("contact", [one, two, leaverNumber])
      .order("contact");
    if (error) {
      throw error;
    }
    return data ?? [];
  }

  async function deliver(body: Record<string, unknown>) {
    const payload = JSON.stringify(body);
    return handleStripeWebhook({
      rawBody: payload,
      signature: verificationStripe().webhooks.generateTestHeaderString({
        payload,
        secret: webhookSecret,
      }),
      webhookSecret,
      secret,
      stripe: verificationStripe(),
      canceller: {
        async cancelSubscription() {
          throw new Error("no cancel expected");
        },
      },
    });
  }

  it("exports everything stored about the member, and nothing about anyone else", async () => {
    const { data, error } = await session.rpc("member_export_data");
    expect(error).toBeNull();
    expect(data.person).toMatchObject({
      first_name: "Synthetic",
      surname: "M4D Leaver",
      full_name: "Synthetic M4D Leaver",
      comments: "Synthetic comment",
      location_city: "Synthetic City",
      birth_day: 7,
      birth_month: 3,
      member_number: 951,
    });
    expect(data.person).not.toHaveProperty("user_id");
    expect(data.emails.map((e: { address: string }) => e.address)).toEqual([one, two]);
    expect(data.local_groups).toEqual(["Athens"]);
    expect(data.application).toMatchObject({ status: "accepted" });
    expect(data.application).not.toHaveProperty("reviewed_by");
    expect(data.memberships).toHaveLength(2);
    expect(data.payments).toHaveLength(2);
    expect(data.consents).toHaveLength(1);
    expect(data.mailing_lists).toEqual([expect.objectContaining({ list: "Announcements", wants_it: true })]);
    expect(data.whatsapp.invite_opened_at).not.toBeNull();
    expect(data.emails_written_to_you.map((e: { to: string }) => e.to).sort()).toEqual([one, two]);
    const text = JSON.stringify(data);
    expect(text).not.toContain(otherEmail);
    expect(text).not.toContain("SYNTHETIC OTHER PAYER");
    expect(text).not.toContain("synthetic details");
  });

  it("refuses the export and the deletion to anon, a non-active person and an admin", async () => {
    const expiredSession = (await signIn(secret, expiredEmail, expired)).session;
    const anon = anonClient();

    expect((await anon.rpc("member_export_data")).error?.code).toBe("42501");
    expect((await anon.rpc("member_delete_account")).error?.code).toBe("42501");
    expect((await expiredSession.rpc("member_export_data")).error?.message).toBe("not an active member");
    expect((await expiredSession.rpc("member_delete_account")).error?.message).toBe(
      "not an active member",
    );
    expect((await adminSession.rpc("member_delete_account")).error?.message).toBe("admin cannot delete");
    expect(await rows("emails", "person_id", admin)).toHaveLength(1);
    expect(await rows("emails", "person_id", expired)).toHaveLength(1);
  });

  it("deletes the account: nothing personal is left, payments stay, other people are untouched", async () => {
    expect(await leftToRemove()).toEqual([]);
    const deleted = await session.rpc("member_delete_account");
    expect(deleted.error).toBeNull();

    for (const table of [
      "emails",
      "person_auth_users",
      "person_local_groups",
      "consents",
      "list_subscriptions",
      "whatsapp",
      "outbox",
    ]) {
      expect(await rows(table, "person_id", leaver), table).toEqual([]);
    }
    expect(await rows("outbox", "to_address", one)).toEqual([]);
    expect(await rows("outbox", "to_address", two)).toEqual([]);
    for (const id of userIds) {
      expect((await secret.auth.admin.getUserById(id)).data.user).toBeNull();
    }

    expect((await rows("people", "id", leaver))[0]).toMatchObject({
      first_name: "Deleted",
      surname: "member",
      full_name: "Deleted member",
      member_number: null,
      whatsapp_number: null,
      location_city: null,
      location_country: null,
      birth_day: null,
      birth_month: null,
      linkedin_url: null,
      private_area_url: null,
      connection_note: "Account deleted",
      comments: null,
      stripe_customer_id: null,
    });

    const memberships = await rows("memberships", "person_id", leaver);
    expect(memberships).toHaveLength(2);
    for (const membership of memberships) {
      expect(membership).toMatchObject({
        status: "cancelled",
        stripe_customer_id: null,
        stripe_subscription_id: null,
        pending_cancel_subscription_id: null,
        note: membership.source === "manual" ? "Account deleted" : null,
      });
    }

    const payments = await rows("payments", "person_id", leaver);
    expect(
      payments
        .map((p) => ({
          amount: Number(p.amount),
          paid_on: p.paid_on,
          stripe_invoice_id: p.stripe_invoice_id,
          bank_reference: p.bank_reference,
        }))
        .sort((a, b) => a.paid_on.localeCompare(b.paid_on)),
    ).toEqual([
      { amount: 10, paid_on: "2023-12-01", stripe_invoice_id: null, bank_reference: "Removed" },
      { amount: 10, paid_on: "2026-11-06", stripe_invoice_id: "in_m4d_paid", bank_reference: null },
    ]);

    const audit = await rows("audit_log", "target_person_id", leaver);
    expect(audit.every((row) => row.details === null)).toBe(true);
    expect(audit.map((row) => row.action).sort()).toEqual(["account_deleted", "set_end_date"]);

    expect((await session.from("people").select("id").eq("id", leaver)).data).toEqual([]);
    expect((await session.rpc("member_export_data")).error?.message).toBe("not an active member");
    expect(await snapshot(other)).toEqual(otherBefore);
  });

  it("leaves the primary email and the number on to remove, until an admin ticks them", async () => {
    const list = await secret.from("mailing_lists").select("id").eq("name", "Announcements").single();
    const left = await leftToRemove();
    // The group the leaver was in keeps the primary email, not the second
    // address. The community keeps the number. Nothing points at the person.
    expect(left).toEqual([
      { id: expect.any(String), mailing_list_id: null, contact: leaverNumber },
      { id: expect.any(String), mailing_list_id: list.data?.id, contact: one },
    ]);

    for (const row of left) {
      expect((await adminSession.rpc("admin_clear_pending_removal", { p_id: row.id })).error).toBeNull();
    }
    expect(await leftToRemove()).toEqual([]);

    const audit = await rows("audit_log", "actor_id", admin);
    expect(audit.map((row) => [row.action, row.target_person_id, row.details]).sort()).toEqual([
      ["list_removed", null, "Announcements, deleted account"],
      ["whatsapp_removed", null, "Deleted account"],
    ]);
    const text = JSON.stringify(audit);
    expect(text).not.toContain(one);
    expect(text).not.toContain(leaverNumber);
  });

  it("deletes a person with no number and no email left, who leaves nothing to remove", async () => {
    const total = async () =>
      (await secret.from("pending_removals").select("id", { count: "exact", head: true })).count;
    const signedIn = await signIn(secret, bareEmail, bare);
    // No member function removes the last email. Take it away by hand, so
    // neither insert of the deletion has anything to keep. Clear email_id
    // first: deleting the row would also delete the sign-in link, and the
    // session would no longer count as this member. Seed login ids keep a
    // null email_id for the same reason.
    execute(`
      update public.person_auth_users
      set email_id = null
      where user_id = '${signedIn.userId}';
      delete from public.emails where person_id = '${bare}';
    `);
    const before = await total();

    expect((await signedIn.session.rpc("member_delete_account")).error).toBeNull();

    expect((await rows("people", "id", bare))[0]).toMatchObject({ full_name: "Deleted member" });
    expect(await rows("list_subscriptions", "person_id", bare)).toEqual([]);
    expect(await rows("whatsapp", "person_id", bare)).toEqual([]);
    expect(await total()).toBe(before);
  });

  it("answers 200 to late Stripe events for the deleted person and writes no email", async () => {
    const before = await rows("memberships", "person_id", leaver);

    const ended = await deliver(
      event("evt_m4d_deleted", "customer.subscription.deleted", {
        id: "sub_m4d",
        object: "subscription",
        status: "canceled",
        metadata: { person_id: leaver },
      }),
    );
    expect(ended.status).toBe(200);
    expect(await rows("memberships", "person_id", leaver)).toEqual(before);

    const paid = await deliver(event("evt_m4d_late", "invoice.paid", invoice("in_m4d_late", leaver)));
    expect(paid.status).toBe(200);
    expect((await rows("memberships", "person_id", leaver)).map((m) => m.status)).toEqual([
      "cancelled",
      "cancelled",
    ]);
    expect(await rows("outbox", "person_id", leaver)).toEqual([]);
    expect((await rows("people", "id", leaver))[0]).toMatchObject({ full_name: "Deleted member" });
  });

  it("stores an event for an unknown person and answers 200", async () => {
    const paid = await deliver(event("evt_m4d_unknown_paid", "invoice.paid", invoice("in_m4d_unknown", unknown)));
    const ended = await deliver(
      event("evt_m4d_unknown_ended", "customer.subscription.deleted", {
        id: "sub_m4d_unknown",
        object: "subscription",
        status: "canceled",
        metadata: { person_id: unknown },
      }),
    );
    expect(paid.status).toBe(200);
    expect(ended.status).toBe(200);
    const stored = await secret
      .from("stripe_events")
      .select("id")
      .in("id", ["evt_m4d_unknown_paid", "evt_m4d_unknown_ended"]);
    expect(stored.data).toHaveLength(2);
    expect(await rows("payments", "stripe_invoice_id", "in_m4d_unknown")).toEqual([]);
    expect(await rows("people", "id", unknown)).toEqual([]);
  });
});
