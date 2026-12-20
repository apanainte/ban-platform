import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  deleteSessionAuthUsersSql,
  execute,
  loadLocalEnv,
  secretClient,
  signIn,
} from "./db-test-helpers";
import { renewalIsRetrying } from "./renewal-retry";
import { verificationStripe } from "./stripe";
import { handleStripeWebhook } from "./stripe-webhook";

// R43: while Stripe retries a failed yearly renewal, the member sees a
// notice and a link to update the card. Synthetic people 941 to 943.
const member = "20000000-0000-4000-8000-000000000941";
const other = "20000000-0000-4000-8000-000000000942";
const leaver = "20000000-0000-4000-8000-000000000943";
const memberEmail = "synthetic.r43.member@example.com";
const otherEmail = "synthetic.r43.other@example.com";
const leaverEmail = "synthetic.r43.leaver@example.com";
const webhookSecret = ["whsec", "r43", "local"].join("_");
const endedOn = "2026-12-10T00:00:00.000Z";
const renewedTo = "2027-12-10T00:00:00.000Z";
let eventNumber = 0;

const unix = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);

function failedInvoice(input: {
  id: string;
  personId?: string;
  subscriptionId?: string;
  nextAttempt: string | null;
  billingReason?: string;
}) {
  return {
    id: input.id,
    object: "invoice",
    customer: "cus_r43",
    currency: "eur",
    amount_paid: 0,
    billing_reason: input.billingReason ?? "subscription_cycle",
    next_payment_attempt: input.nextAttempt ? unix(input.nextAttempt) : null,
    parent: {
      type: "subscription_details",
      subscription_details: {
        subscription: input.subscriptionId ?? "sub_r43",
        metadata: { person_id: input.personId ?? member },
      },
    },
    lines: { data: [{ period: { end: unix(renewedTo) }, metadata: { person_id: input.personId ?? member } }] },
  };
}

function paidInvoice(id: string) {
  const at = unix(renewedTo);
  return {
    id,
    object: "invoice",
    customer: "cus_r43",
    currency: "eur",
    amount_paid: 1000,
    status_transitions: { paid_at: unix("2026-12-14T00:00:00.000Z") },
    period_end: at,
    parent: {
      type: "subscription_details",
      subscription_details: { subscription: "sub_r43", metadata: { person_id: member } },
    },
    lines: { data: [{ period: { end: at }, metadata: { person_id: member } }] },
  };
}

function event(type: string, object: Record<string, unknown>, created = "2026-12-10T06:00:00.000Z") {
  eventNumber += 1;
  return { id: `evt_r43_${eventNumber}`, object: "event", type, created: unix(created), livemode: false, data: { object } };
}

describe("payment failed: update your card (R43)", () => {
  let secret: SupabaseClient;

  async function deliver(body: Record<string, unknown>) {
    const payload = JSON.stringify(body);
    return handleStripeWebhook({
      rawBody: payload,
      signature: verificationStripe().webhooks.generateTestHeaderString({ payload, secret: webhookSecret }),
      webhookSecret,
      secret,
      stripe: verificationStripe(),
      canceller: { async cancelSubscription() {} },
    });
  }

  function cleanUp(): void {
    execute(`
      delete from public.payments where person_id in ('${member}', '${other}', '${leaver}') or stripe_invoice_id like 'in_r43_%';
      delete from public.outbox where person_id in ('${member}', '${other}', '${leaver}');
      delete from public.audit_log where target_person_id in ('${member}', '${other}', '${leaver}');
      ${deleteSessionAuthUsersSql(`'${member}', '${other}', '${leaver}'`)}
      delete from public.people where id in ('${member}', '${other}', '${leaver}');
      delete from public.stripe_events where id like 'evt_r43_%';
    `);
  }

  beforeAll(() => {
    loadLocalEnv();
    process.env.NEXT_PUBLIC_SITE_URL = "http://127.0.0.1:3000";
    cleanUp();
    execute(`
      insert into public.people (id, first_name, surname, best_alumnus) values
        ('${member}', 'Synthetic', 'R43 Member', true),
        ('${other}', 'Synthetic', 'R43 Other', true),
        ('${leaver}', 'Synthetic', 'R43 Leaver', true);
      insert into public.emails (person_id, address, kind, is_primary) values
        ('${member}', '${memberEmail}', 'personal', true),
        ('${other}', '${otherEmail}', 'personal', true),
        ('${leaver}', '${leaverEmail}', 'personal', true);
      insert into public.memberships (person_id, status, started_at, ends_at, source, stripe_customer_id, stripe_subscription_id, note) values
        ('${member}', 'member', '2025-12-10', '${endedOn}', 'stripe', 'cus_r43', 'sub_r43', 'r43'),
        ('${other}', 'member', '2025-12-10', '${endedOn}', 'stripe', 'cus_r43b', 'sub_r43b', 'r43'),
        ('${leaver}', 'member', now() - interval '1 month', now() + interval '11 months', 'stripe', 'cus_r43c', 'sub_r43c', 'r43');
    `);
    secret = secretClient();
  });

  beforeEach(() => {
    // An ended subscription clears it on the membership; each test starts
    // with the subscription live again.
    execute(`
      delete from public.renewal_retries where person_id in ('${member}', '${other}', '${leaver}');
      update public.memberships set stripe_subscription_id = 'sub_r43' where person_id = '${member}';
    `);
  });

  afterAll(() => {
    cleanUp();
  });

  it("shows the notice while Stripe retries, to the member only, and ends it when the renewal is paid", async () => {
    const failed = event(
      "invoice.payment_failed",
      failedInvoice({ id: "in_r43_1", nextAttempt: "2026-12-13T06:00:00.000Z" }),
    );
    expect((await deliver(failed)).status).toBe(200);
    expect((await deliver(failed)).status).toBe(200);
    expect(await renewalIsRetrying(secret, member)).toBe(true);

    // The member reads their own row; another member reads nothing.
    const own = await signIn(secret, memberEmail, member);
    expect(await renewalIsRetrying(own.session, member)).toBe(true);
    const stranger = await signIn(secret, otherEmail, other);
    expect(await renewalIsRetrying(stranger.session, member)).toBe(false);

    // A retry succeeds: the notice goes and the end date moves on.
    expect((await deliver(event("invoice.paid", paidInvoice("in_r43_1"), "2026-12-13T06:00:00.000Z"))).status).toBe(
      200,
    );
    expect(await renewalIsRetrying(secret, member)).toBe(false);
    const { data } = await secret.from("memberships").select("ends_at").eq("person_id", member).single();
    expect(new Date(data?.ends_at ?? "").toISOString()).toBe(renewedTo);

    // A failure event for that invoice that arrives late changes nothing.
    const late = event(
      "invoice.payment_failed",
      failedInvoice({ id: "in_r43_1", nextAttempt: "2026-12-16T06:00:00.000Z" }),
      "2026-12-13T05:00:00.000Z",
    );
    expect((await deliver(late)).status).toBe(200);
    expect(await renewalIsRetrying(secret, member)).toBe(false);
    execute(`
      delete from public.payments where stripe_invoice_id = 'in_r43_1';
      update public.memberships set ends_at = '${endedOn}' where person_id = '${member}';
    `);
  });

  it("ends the notice after the last failed retry, or when the subscription ends", async () => {
    await deliver(event("invoice.payment_failed", failedInvoice({ id: "in_r43_2", nextAttempt: "2026-12-13T06:00:00.000Z" })));
    expect(await renewalIsRetrying(secret, member)).toBe(true);
    // The last try: Stripe names no next attempt.
    await deliver(
      event("invoice.payment_failed", failedInvoice({ id: "in_r43_2", nextAttempt: null }), "2026-12-24T06:00:00.000Z"),
    );
    expect(await renewalIsRetrying(secret, member)).toBe(false);

    await deliver(event("invoice.payment_failed", failedInvoice({ id: "in_r43_3", nextAttempt: "2026-12-13T06:00:00.000Z" })));
    expect(await renewalIsRetrying(secret, member)).toBe(true);
    const deleted = event("customer.subscription.deleted", {
      id: "sub_r43",
      object: "subscription",
      metadata: { person_id: member },
    });
    expect((await deliver(deleted)).status).toBe(200);
    expect(await renewalIsRetrying(secret, member)).toBe(false);
  });

  it("does not bring the notice back when Stripe delivers an earlier failure late", async () => {
    // The subscription ended first; a retrying failure arrives after it.
    await deliver(event("customer.subscription.deleted", { id: "sub_r43", object: "subscription", metadata: { person_id: member } }));
    await deliver(event("invoice.payment_failed", failedInvoice({ id: "in_r43_6", nextAttempt: "2026-12-13T06:00:00.000Z" })));
    expect(await renewalIsRetrying(secret, member)).toBe(false);

    execute(`
      delete from public.renewal_retries where person_id = '${member}';
      update public.memberships set stripe_subscription_id = 'sub_r43' where person_id = '${member}';
    `);
    // The last try came first; an earlier retrying failure arrives after it.
    await deliver(event("invoice.payment_failed", failedInvoice({ id: "in_r43_7", nextAttempt: null }), "2026-12-24T06:00:00.000Z"));
    await deliver(event("invoice.payment_failed", failedInvoice({ id: "in_r43_7", nextAttempt: "2026-12-13T06:00:00.000Z" })));
    expect(await renewalIsRetrying(secret, member)).toBe(false);

    // Next year's renewal of the same subscription can still fail and show.
    await deliver(event("invoice.payment_failed", failedInvoice({ id: "in_r43_8", nextAttempt: "2026-12-13T06:00:00.000Z" })));
    expect(await renewalIsRetrying(secret, member)).toBe(true);
  });

  it("keeps the notice when an old subscription ends, and forgets a failure older than the retry window", async () => {
    await deliver(event("invoice.payment_failed", failedInvoice({ id: "in_r43_9", nextAttempt: "2026-12-13T06:00:00.000Z" })));
    await deliver(event("customer.subscription.deleted", { id: "sub_r43_old", object: "subscription", metadata: { person_id: member } }));
    expect(await renewalIsRetrying(secret, member)).toBe(true);
    // Thirty days after the failure the notice is gone, even with no event.
    expect(await renewalIsRetrying(secret, member, new Date("2027-01-10T06:00:00.000Z"))).toBe(false);
  });

  it("lists failed renewal payments in the data download and removes them with the account (R13)", async () => {
    execute(`
      insert into public.renewal_retries (person_id, subscription_id, invoice_id, failed_at)
      values ('${leaver}', 'sub_r43c', 'in_r43_10', now());
    `);
    const { session } = await signIn(secret, leaverEmail, leaver);
    const exported = await session.rpc("member_export_data");
    expect(exported.error).toBeNull();
    expect((exported.data as { renewal_payment_failures: unknown[] }).renewal_payment_failures).toEqual([
      expect.objectContaining({ subscription: "sub_r43c", invoice: "in_r43_10", stopped_at: null }),
    ]);
    const deleted = await session.rpc("member_delete_account");
    expect(deleted.error).toBeNull();
    const { count } = await secret
      .from("renewal_retries")
      .select("invoice_id", { count: "exact", head: true })
      .eq("person_id", leaver);
    expect(count).toBe(0);
  });

  it("ignores a failed first payment and a subscription that is not the current one", async () => {
    await deliver(
      event(
        "invoice.payment_failed",
        failedInvoice({ id: "in_r43_4", personId: other, subscriptionId: "sub_r43b", nextAttempt: "2026-12-13T06:00:00.000Z", billingReason: "subscription_create" }),
      ),
    );
    await deliver(
      event(
        "invoice.payment_failed",
        failedInvoice({ id: "in_r43_5", personId: other, subscriptionId: "sub_old", nextAttempt: "2026-12-13T06:00:00.000Z" }),
      ),
    );
    expect(await renewalIsRetrying(secret, other)).toBe(false);
  });
});
