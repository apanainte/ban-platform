import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { personalEmailError } from "./application";
import { addMember, recordPayment, setEndDate } from "./admin-membership";
import { clearSignInSends, signIn as openSession, useLocalMailpit } from "./db-test-helpers";
import { readPersonState } from "./read-person-state";
import { requestSignInLink } from "./sign-in";
import { addMemberConsentVersion, membershipEndedEmail, renewedEmail, welcomeEmail } from "./messages";
import { handleStripeWebhook, type SubscriptionCanceller } from "./stripe-webhook";
import { verificationStripe } from "./stripe";

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const cli = join(repoRoot, "node_modules", ".bin", "supabase");
const mailpit = "http://127.0.0.1:54324";
const webhookSecret = ["whsec", "m3", "local"].join("_");
const payerId = "20000000-0000-4000-8000-000000000901";
const payerEmail = "synthetic.m3.pay@example.com";
const addedEmail = "synthetic.m3.added@example.com";
const firstPeriod = "2027-12-05T00:00:00.000Z";
const renewalPeriod = "2028-12-05T00:00:00.000Z";
const earlierPeriod = "2026-06-01T00:00:00.000Z";
const endedOn = "2026-12-04T00:00:00.000Z";

function pid(i: number): string {
  return `20000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
}

function emailOf(i: number): string {
  return `synthetic.person.${String(i).padStart(2, "0")}@example.com`;
}

function loadLocalEnv(): void {
  if (process.env.SUPABASE_SECRET_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return;
  }
  const file = join(repoRoot, ".env.local");
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) {
      continue;
    }
    const [name, ...rest] = trimmed.split("=");
    if (name && process.env[name] === undefined) {
      process.env[name] = rest.join("=");
    }
  }
}

function execute(sql: string): void {
  const dir = mkdtempSync(join(tmpdir(), "ban-m3-"));
  const file = join(dir, "query.sql");
  writeFileSync(file, sql);
  try {
    execFileSync(cli, ["--log-level", "error", "db", "query", "-f", file], {
      cwd: repoRoot,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    const stderr =
      error && typeof error === "object" && "stderr" in error
        ? String((error as { stderr?: Buffer }).stderr ?? "")
        : "";
    const stdout =
      error && typeof error === "object" && "stdout" in error
        ? String((error as { stdout?: Buffer }).stdout ?? "")
        : "";
    throw new Error(`${stderr}\n${stdout}`.trim() || "db query failed");
  }
}

function secretClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Missing local Supabase URL or secret key");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function publishableClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Missing local Supabase URL or publishable key");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function clearMail(): Promise<void> {
  await fetch(`${mailpit}/api/v1/messages`, { method: "DELETE" });
}

async function waitForRecipients(emails: string[]): Promise<string[]> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const recipients = await mailRecipients();
    if (emails.every((email) => recipients.includes(email))) {
      return recipients;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return mailRecipients();
}

async function mailRecipients(): Promise<string[]> {
  const list = (await fetch(`${mailpit}/api/v1/messages`).then((response) => response.json())) as {
    messages?: { To?: { Address?: string }[] }[];
  };
  return (list.messages ?? []).flatMap((message) =>
    (message.To ?? []).map((to) => to.Address?.toLowerCase() ?? ""),
  );
}

async function sessionFor(secret: SupabaseClient, email: string): Promise<SupabaseClient> {
  const { data, error } = await secret.from("emails").select("person_id").eq("address", email).single();
  if (error || !data) {
    throw error ?? new Error("email missing");
  }
  return (await openSession(secret, email, data.person_id)).session;
}

function unix(iso: string): number {
  return Date.parse(iso) / 1000;
}

function event(id: string, type: string, object: Record<string, unknown>) {
  return { id, object: "event", type, livemode: false, data: { object } };
}

function invoice(input: {
  id: string;
  subscriptionId: string;
  periodEnd: string;
  amountPaid?: number;
}) {
  const at = unix(input.periodEnd);
  return {
    id: input.id,
    object: "invoice",
    customer: "cus_m3",
    currency: "eur",
    amount_paid: input.amountPaid ?? 1000,
    status_transitions: { paid_at: at },
    period_end: at,
    parent: {
      type: "subscription_details",
      subscription_details: {
        subscription: input.subscriptionId,
        metadata: { person_id: payerId },
      },
    },
    lines: { data: [{ period: { end: at }, metadata: { person_id: payerId } }] },
  };
}

describe("sign-in and the person state", () => {
  let secret: SupabaseClient;
  const allowed = [1, 2, 3, 4, 5, 6, 8].map(emailOf);
  const cancelled = emailOf(7);

  beforeAll(async () => {
    loadLocalEnv();
    useLocalMailpit();
    process.env.NEXT_PUBLIC_SITE_URL = "http://127.0.0.1:3000";
    secret = secretClient();
    clearSignInSends("synthetic.person.%");
    await clearMail();
  });

  afterAll(async () => {
    execute(`
      delete from public.person_auth_users
      where user_id not in (
        '10000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000002',
        '10000000-0000-4000-8000-000000000008'
      );
    `);
  });

  it("sends a link to every state except cancelled, and nothing to an unknown email", async () => {
    for (const email of allowed) {
      expect(await requestSignInLink(secret, email)).toEqual({ sent: true });
    }
    expect(await requestSignInLink(secret, cancelled)).toEqual({ sent: false });
    expect(await requestSignInLink(secret, "nobody.m3@example.com")).toEqual({ sent: false });

    const recipients = await waitForRecipients(allowed);
    for (const email of allowed) {
      expect(recipients).toContain(email);
    }
    expect(recipients).not.toContain(cancelled);
    expect(recipients).not.toContain("nobody.m3@example.com");
  });

  it("keeps both sessions when one person signs in with two emails", async () => {
    const personId = pid(2);
    const personal = emailOf(2);
    const ban = "synthetic.person.02@bestalumni.net";
    expect(await requestSignInLink(secret, ban)).toEqual({ sent: true });
    const first = await sessionFor(secret, personal);
    const second = await sessionFor(secret, ban);

    const own = async (client: SupabaseClient) => {
      const { data, error } = await client.from("people").select("id");
      if (error) {
        throw error;
      }
      return data?.map((row) => row.id) ?? [];
    };

    expect(await own(first)).toEqual([personId]);
    expect(await own(second)).toEqual([personId]);
    expect(await own(first)).toEqual([personId]);

    const { count, error: linkError } = await secret
      .from("person_auth_users")
      .select("user_id", { count: "exact", head: true })
      .eq("person_id", personId);
    if (linkError) {
      throw linkError;
    }
    expect(count).toBeGreaterThanOrEqual(3);
  });

  it("reads every state from the database, including yesterday and an end equal to now", async () => {
    const expectations: { email: string; state: string; admin: boolean }[] = [
      { email: emailOf(3), state: "applied", admin: false },
      { email: emailOf(4), state: "rejected", admin: false },
      { email: emailOf(5), state: "accepted", admin: false },
      { email: emailOf(2), state: "active", admin: false },
      { email: emailOf(8), state: "expired", admin: false },
      { email: emailOf(6), state: "suspended", admin: false },
      { email: emailOf(7), state: "cancelled", admin: false },
      { email: emailOf(1), state: "active", admin: true },
    ];

    for (const item of expectations) {
      const client = await sessionFor(secret, item.email);
      const session = await readPersonState(client, secret);
      expect(session).toMatchObject({
        signedIn: true,
        state: item.state,
        isAdmin: item.admin,
      });
    }

    const exact = "2026-12-05T15:00:00.000Z";
    const personId = pid(9);
    const { data: original, error } = await secret
      .from("memberships")
      .select("ends_at")
      .eq("person_id", personId)
      .single();
    if (error) {
      throw error;
    }
    const { error: updateError } = await secret
      .from("memberships")
      .update({ ends_at: exact })
      .eq("person_id", personId);
    if (updateError) {
      throw updateError;
    }
    try {
      const client = await sessionFor(secret, emailOf(9));
      const session = await readPersonState(client, secret, new Date(exact));
      expect(session).toMatchObject({ signedIn: true, state: "expired", isAdmin: false });
    } finally {
      await secret.from("memberships").update({ ends_at: original?.ends_at }).eq("person_id", personId);
    }
  });
});

describe("stripe webhook", () => {
  let secret: SupabaseClient;
  const cancelledSubs: string[] = [];
  const canceller: SubscriptionCanceller = {
    async cancelSubscription(subscriptionId) {
      cancelledSubs.push(subscriptionId);
    },
  };

  beforeAll(() => {
    loadLocalEnv();
    process.env.NEXT_PUBLIC_SITE_URL = "http://127.0.0.1:3000";
    secret = secretClient();
    execute(`
      insert into public.people (id, first_name, surname, best_alumnus)
      values ('${payerId}', 'Synthetic', 'Payer M3', true)
    `);
    execute(`
      insert into public.emails (person_id, address, kind, is_primary)
      values ('${payerId}', '${payerEmail}', 'personal', true)
    `);
    execute(`
      insert into public.applications (person_id, applied_at, status, reviewed_by, reviewed_at)
      values ('${payerId}', now(), 'accepted', '${pid(1)}', now())
    `);
  });

  afterAll(() => {
    execute(`delete from public.payments where person_id = '${payerId}' or stripe_invoice_id like 'in_m3_%'`);
    execute(`delete from public.outbox where person_id = '${payerId}' or to_address = '${payerEmail}'`);
    execute(`delete from public.audit_log where target_person_id = '${payerId}'`);
    execute(`delete from public.people where id = '${payerId}'`);
    execute(`delete from public.stripe_events where id like 'evt_m3_%'`);
  });

  async function deliver(body: Record<string, unknown>, signature = "signed") {
    const payload = JSON.stringify(body);
    const header =
      signature === "signed"
        ? verificationStripe().webhooks.generateTestHeaderString({
            payload,
            secret: webhookSecret,
          })
        : signature;
    return handleStripeWebhook({
      rawBody: payload,
      signature: header,
      webhookSecret,
      secret,
      stripe: verificationStripe(),
      canceller,
    });
  }

  async function membership() {
    const { data, error } = await secret
      .from("memberships")
      .select("status, ends_at, source, stripe_customer_id, stripe_subscription_id, note")
      .eq("person_id", payerId)
      .maybeSingle();
    if (error) {
      throw error;
    }
    return data;
  }

  async function outbox(template?: string) {
    let query = secret.from("outbox").select("template, subject, body").eq("to_address", payerEmail);
    if (template) {
      query = query.eq("template", template);
    }
    const { data, error } = await query;
    if (error) {
      throw error;
    }
    return data ?? [];
  }

  async function paymentCount() {
    const { count, error } = await secret
      .from("payments")
      .select("id", { count: "exact", head: true })
      .eq("person_id", payerId);
    if (error) {
      throw error;
    }
    return count ?? 0;
  }

  it("rejects a bad signature and changes nothing", async () => {
    const before = await paymentCount();
    const missing = await handleStripeWebhook({
      rawBody: "{}",
      signature: null,
      webhookSecret,
      secret,
      stripe: verificationStripe(),
      canceller,
    });
    const bad = await deliver(event("evt_m3_bad", "invoice.paid", { id: "in_ignored" }), "not-a-signature");
    expect(missing.status).toBe(400);
    expect(bad.status).toBe(400);
    expect(await paymentCount()).toBe(before);
    const { count, error } = await secret
      .from("stripe_events")
      .select("id", { count: "exact", head: true })
      .eq("id", "evt_m3_bad");
    if (error) {
      throw error;
    }
    expect(count).toBe(0);
  });

  it("turns the first invoice into a member and stores the welcome email", async () => {
    const first = event(
      "evt_m3_first",
      "invoice.paid",
      invoice({ id: "in_m3_first", subscriptionId: "sub_m3", periodEnd: firstPeriod }),
    );
    expect((await deliver(first)).status).toBe(200);
    expect((await deliver(first)).status).toBe(200);

    const row = await membership();
    expect(row).toMatchObject({
      status: "member",
      source: "stripe",
      stripe_customer_id: "cus_m3",
      stripe_subscription_id: "sub_m3",
    });
    expect(new Date(row?.ends_at ?? "").toISOString()).toBe(firstPeriod);
    expect(await paymentCount()).toBe(1);

    const { data: payment, error } = await secret
      .from("payments")
      .select("method, amount, currency, stripe_invoice_id, stripe_payment_intent_id")
      .eq("stripe_invoice_id", "in_m3_first")
      .single();
    if (error) {
      throw error;
    }
    expect(payment).toMatchObject({
      method: "stripe",
      currency: "EUR",
      stripe_invoice_id: "in_m3_first",
      stripe_payment_intent_id: null,
    });
    expect(Number(payment?.amount)).toBe(10);

    const welcome = welcomeEmail("Synthetic", new Date(firstPeriod));
    expect(await outbox("welcome")).toEqual([
      { template: "welcome", subject: welcome.subject, body: welcome.body },
    ]);

    const { data: numbered, error: numberError } = await secret
      .from("people")
      .select("member_number")
      .eq("id", payerId)
      .single();
    if (numberError) {
      throw numberError;
    }
    expect(numbered?.member_number).toBeGreaterThan(0);
  });

  it("lets invoice.paid arrive before checkout.session.completed", async () => {
    const before = await membership();
    const result = await deliver(
      event("evt_m3_checkout", "checkout.session.completed", {
        id: "cs_m3",
        object: "checkout.session",
        client_reference_id: payerId,
        customer: "cus_other",
        subscription: "sub_other",
      }),
    );
    expect(result.status).toBe(200);
    const after = await membership();
    expect(after).toMatchObject({
      status: "member",
      stripe_customer_id: before?.stripe_customer_id,
      stripe_subscription_id: before?.stripe_subscription_id,
      ends_at: before?.ends_at,
    });
    expect(await outbox()).toHaveLength(1);
  });

  it("renews on a later invoice and cancels the previous subscription", async () => {
    const renewal = event(
      "evt_m3_renew",
      "invoice.paid",
      invoice({ id: "in_m3_renew", subscriptionId: "sub_m3_new", periodEnd: renewalPeriod }),
    );
    expect((await deliver(renewal)).status).toBe(200);
    expect((await deliver(renewal)).status).toBe(200);

    const row = await membership();
    expect(new Date(row?.ends_at ?? "").toISOString()).toBe(renewalPeriod);
    expect(row?.stripe_subscription_id).toBe("sub_m3_new");
    expect(cancelledSubs).toEqual(["sub_m3"]);
    expect(await paymentCount()).toBe(2);

    const renewed = renewedEmail("Synthetic", new Date(renewalPeriod));
    expect(await outbox("renewed")).toEqual([
      { template: "renewed", subject: renewed.subject, body: renewed.body },
    ]);
  });

  it("does not move an end date backwards", async () => {
    const before = await membership();
    const result = await deliver(
      event(
        "evt_m3_back",
        "invoice.paid",
        invoice({ id: "in_m3_back", subscriptionId: "sub_m3_new", periodEnd: earlierPeriod }),
      ),
    );
    expect(result.status).toBe(200);
    const after = await membership();
    expect(after?.ends_at).toBe(before?.ends_at);
    expect(await outbox("renewed")).toHaveLength(1);
    expect(await paymentCount()).toBe(3);
  });

  it("records a payment for a suspended person and changes nothing else", async () => {
    const { error } = await secret
      .from("memberships")
      .update({ status: "suspended", note: "Synthetic suspension for the webhook test." })
      .eq("person_id", payerId);
    if (error) {
      throw error;
    }
    const before = await membership();
    const result = await deliver(
      event(
        "evt_m3_suspended",
        "invoice.paid",
        invoice({ id: "in_m3_suspended", subscriptionId: "sub_m3_new", periodEnd: renewalPeriod }),
      ),
    );
    expect(result.status).toBe(200);
    const after = await membership();
    expect(after?.status).toBe("suspended");
    expect(after?.ends_at).toBe(before?.ends_at);
    expect(await outbox("welcome")).toHaveLength(1);
    expect(await outbox("renewed")).toHaveLength(1);
    expect(await paymentCount()).toBe(4);

    const { data: audit, error: auditError } = await secret
      .from("audit_log")
      .select("action, details")
      .eq("target_person_id", payerId)
      .eq("action", "stripe_payment_ignored");
    if (auditError) {
      throw auditError;
    }
    expect(audit?.[0]?.details).toContain("in_m3_suspended");
    expect(audit?.[0]?.details).toContain("suspended");
  });

  it("sends membership_ended only when the person is not active and has no other subscription", async () => {
    const { error } = await secret
      .from("memberships")
      .update({
        status: "member",
        ends_at: renewalPeriod,
        note: null,
      })
      .eq("person_id", payerId);
    if (error) {
      throw error;
    }

    const whileActive = await deliver(
      event("evt_m3_deleted_active", "customer.subscription.deleted", {
        id: "sub_m3_new",
        object: "subscription",
        metadata: { person_id: payerId },
      }),
    );
    expect(whileActive.status).toBe(200);
    expect(await outbox("membership_ended")).toEqual([]);
    expect(new Date((await membership())?.ends_at ?? "").toISOString()).toBe(renewalPeriod);

    const { error: expireError } = await secret
      .from("memberships")
      .update({ ends_at: endedOn })
      .eq("person_id", payerId);
    if (expireError) {
      throw expireError;
    }
    const ended = await deliver(
      event("evt_m3_deleted", "customer.subscription.deleted", {
        id: "sub_m3_new",
        object: "subscription",
        metadata: { person_id: payerId },
      }),
    );
    expect(ended.status).toBe(200);
    const email = membershipEndedEmail("Synthetic", new Date(endedOn));
    expect(await outbox("membership_ended")).toEqual([
      { template: "membership_ended", subject: email.subject, body: email.body },
    ]);
    expect(new Date((await membership())?.ends_at ?? "").toISOString()).toBe(endedOn);
    expect((await membership())?.stripe_subscription_id).toBeNull();
  });

  it("does not cancel a subscription that has already ended when the person renews", async () => {
    const cancelsBefore = cancelledSubs.length;
    const result = await deliver(
      event(
        "evt_m3_after_end",
        "invoice.paid",
        invoice({ id: "in_m3_after_end", subscriptionId: "sub_m3_after", periodEnd: renewalPeriod }),
      ),
    );
    expect(result.status).toBe(200);
    expect(cancelledSubs).toHaveLength(cancelsBefore);
    expect((await membership())?.stripe_subscription_id).toBe("sub_m3_after");
    expect(await paymentCount()).toBe(5);
  });

  it("stores an invoice that is not ours and does not change the person", async () => {
    const before = await paymentCount();
    const result = await deliver(
      event("evt_m3_foreign", "invoice.paid", {
        id: "in_m3_foreign",
        object: "invoice",
        currency: "eur",
        amount_paid: 1000,
      }),
    );
    expect(result.status).toBe(200);
    expect(await paymentCount()).toBe(before);
    const { count, error } = await secret
      .from("stripe_events")
      .select("id", { count: "exact", head: true })
      .eq("id", "evt_m3_foreign");
    if (error) {
      throw error;
    }
    expect(count).toBe(1);
  });

  it("stores any other event and leaves the membership alone", async () => {
    const before = await membership();
    const emails = (await outbox()).length;
    const result = await deliver(
      event("evt_m3_failed", "invoice.payment_failed", { id: "in_m3_failed", object: "invoice" }),
    );
    expect(result.status).toBe(200);
    expect(await membership()).toMatchObject({
      status: before?.status,
      ends_at: before?.ends_at,
    });
    expect(await outbox()).toHaveLength(emails);
    const { count, error } = await secret
      .from("stripe_events")
      .select("id", { count: "exact", head: true })
      .eq("id", "evt_m3_failed");
    if (error) {
      throw error;
    }
    expect(count).toBe(1);
  });
});

describe("manual add and extend", () => {
  let secret: SupabaseClient;
  let admin: SupabaseClient;
  let member: SupabaseClient;

  beforeAll(async () => {
    loadLocalEnv();
    useLocalMailpit();
    process.env.NEXT_PUBLIC_SITE_URL = "http://127.0.0.1:3000";
    secret = secretClient();
    clearSignInSends("synthetic.person.01@example.com");
    expect(await requestSignInLink(secret, emailOf(1))).toEqual({ sent: true });
    admin = await sessionFor(secret, emailOf(1));
    member = await sessionFor(secret, emailOf(2));
  });

  afterAll(() => {
    execute(`delete from public.payments where person_id in (select id from public.people where full_name in ('Synthetic Added M3', 'Synthetic Bank M3'))`);
    execute(`delete from public.outbox where to_address in ('${addedEmail}', 'synthetic.m3.bank@example.com')`);
    execute(`delete from public.audit_log where target_person_id in (select id from public.people where full_name in ('Synthetic Added M3', 'Synthetic Bank M3'))`);
    execute(`delete from public.people where full_name in ('Synthetic Added M3', 'Synthetic Bank M3')`);
  });

  const addedPlace = { city: " Synthetic  City ", country: "Synthetic Country", birthDay: "29", birthMonth: "2" };

  it("requires a location and a valid birthday on Add member (R27)", async () => {
    await expect(
      addMember(admin, {
        firstName: "Synthetic",
        surname: "Added M3",
        place: { ...addedPlace, birthDay: "31", birthMonth: "4" },
        email: addedEmail,
        bestAlumnus: true,
        connectionNote: "",
        endsAt: new Date(firstPeriod),
        note: "Synthetic note.",
        consent: true,
      }),
    ).rejects.toThrow(/invalid location or birthday/i);
    const refused = await admin.rpc("admin_add_member", {
      p_first_name: "Synthetic",
      p_surname: "Added M3",
      p_city: "Synthetic City",
      p_country: " ",
      p_birth_day: 1,
      p_birth_month: 1,
      p_email: addedEmail,
      p_best_alumnus: true,
      p_connection_note: null,
      p_ends_at: firstPeriod,
      p_note: "Synthetic note.",
      p_welcome_subject: "Synthetic",
      p_welcome_body: "Synthetic",
      p_consent_statement: "Synthetic consent",
      p_consent_version: "2026-12-18",
    });
    expect(refused.error?.message).toBe("invalid location or birthday");
  });

  it("requires a note, records the payment fields, and writes the audit log and the right email", async () => {
    await expect(
      addMember(member, {
        firstName: "Synthetic",
        surname: "Added M3",
      place: addedPlace,
        email: addedEmail,
        bestAlumnus: true,
        connectionNote: "",
        endsAt: new Date(firstPeriod),
        note: "Synthetic note.",
        consent: true,
      }),
    ).rejects.toThrow(/not admin/i);

    await expect(
      addMember(admin, {
        firstName: "Synthetic",
        surname: "Added M3",
      place: addedPlace,
        email: addedEmail,
        bestAlumnus: false,
        connectionNote: "   ",
        endsAt: new Date(firstPeriod),
        note: "Synthetic note.",
        consent: true,
      }),
    ).rejects.toThrow(/connection note required/i);

    await expect(
      addMember(admin, {
        firstName: "Synthetic",
        surname: "Added M3",
      place: addedPlace,
        email: "synthetic.m3.added@bestalumni.net",
        bestAlumnus: true,
        connectionNote: "",
        endsAt: new Date(firstPeriod),
        note: "Synthetic note.",
        consent: true,
      }),
    ).rejects.toThrow(personalEmailError);

    await expect(
      addMember(admin, {
        firstName: "Synthetic",
        surname: "Added M3",
      place: addedPlace,
        email: addedEmail,
        bestAlumnus: true,
        connectionNote: "",
        endsAt: new Date(firstPeriod),
        note: "   ",
        consent: true,
      }),
    ).rejects.toThrow(/note required/i);

    const personId = await addMember(admin, {
      firstName: "Synthetic",
      surname: "Added M3",
      place: addedPlace,
      email: addedEmail,
      bestAlumnus: false,
      connectionNote: "A guest of a local group during a project week.",
      endsAt: new Date(firstPeriod),
      note: "Added by hand. Synthetic note.",
      consent: true,
    });

    const { data: application } = await secret
      .from("applications")
      .select("id")
      .eq("person_id", personId);
    expect(application).toEqual([]);

    const { data: membership, error } = await secret
      .from("memberships")
      .select("status, source, ends_at, note")
      .eq("person_id", personId)
      .single();
    if (error) {
      throw error;
    }
    expect(membership).toMatchObject({
      status: "member",
      source: "manual",
      note: "Added by hand. Synthetic note.",
    });
    const { data: numbered, error: numberError } = await secret
      .from("people")
      .select("member_number, location_city, location_country, birth_day, birth_month")
      .eq("id", personId)
      .single();
    if (numberError) {
      throw numberError;
    }
    expect(numbered?.member_number).toBeGreaterThan(0);
    expect(numbered).toMatchObject({
      location_city: "Synthetic City",
      location_country: "Synthetic Country",
      birth_day: 29,
      birth_month: 2,
    });
    expect(new Date(membership?.ends_at ?? "").toISOString()).toBe(firstPeriod);

    const welcome = welcomeEmail("Synthetic", new Date(firstPeriod));
    const { data: welcomeRows } = await secret
      .from("outbox")
      .select("template, subject, body")
      .eq("to_address", addedEmail);
    expect(welcomeRows).toEqual([
      { template: "welcome", subject: welcome.subject, body: welcome.body },
    ]);

    await expect(
      setEndDate(admin, { personId, endsAt: new Date("2028-01-15T00:00:00.000Z"), note: "  " }),
    ).rejects.toThrow(/note required/i);

    await setEndDate(admin, {
      personId,
      endsAt: new Date("2028-01-15T00:00:00.000Z"),
      note: "Correct the date. Synthetic note.",
    });
    const { data: corrected } = await secret
      .from("memberships")
      .select("ends_at")
      .eq("person_id", personId)
      .single();
    expect(new Date(corrected?.ends_at ?? "").toISOString()).toBe("2028-01-15T00:00:00.000Z");
    const { data: afterCorrection } = await secret
      .from("outbox")
      .select("template")
      .eq("to_address", addedEmail);
    expect(afterCorrection).toEqual([{ template: "welcome" }]);

    await recordPayment(admin, {
      personId,
      method: "bank_transfer",
      amount: 9.79,
      currency: "EUR",
      paidOn: "2026-12-05",
      bankReference: "SYN-M3-0979",
      endsAt: new Date("2028-06-01T00:00:00.000Z"),
      note: "Bank transfer. Synthetic note.",
    });
    await recordPayment(admin, {
      personId,
      method: "manual",
      amount: 20,
      currency: "EUR",
      paidOn: "2026-12-01",
      bankReference: "",
      endsAt: new Date("2027-01-01T00:00:00.000Z"),
      note: "Earlier manual amount. Synthetic note.",
    });

    const { data: payments, error: paymentError } = await secret
      .from("payments")
      .select("method, amount, currency, paid_on, bank_reference")
      .eq("person_id", personId)
      .order("amount", { ascending: true });
    if (paymentError) {
      throw paymentError;
    }
    expect(
      payments?.map((row) => ({
        method: row.method,
        amount: Number(row.amount),
        currency: row.currency,
        paid_on: row.paid_on,
        bank_reference: row.bank_reference,
      })),
    ).toEqual([
      {
        method: "bank_transfer",
        amount: 9.79,
        currency: "EUR",
        paid_on: "2026-12-05",
        bank_reference: "SYN-M3-0979",
      },
      {
        method: "manual",
        amount: 20,
        currency: "EUR",
        paid_on: "2026-12-01",
        bank_reference: null,
      },
    ]);

    const { data: endRow } = await secret
      .from("memberships")
      .select("ends_at")
      .eq("person_id", personId)
      .single();
    expect(new Date(endRow?.ends_at ?? "").toISOString()).toBe("2028-06-01T00:00:00.000Z");

    const renewed = renewedEmail("Synthetic", new Date("2028-06-01T00:00:00.000Z"));
    const { data: emails } = await secret
      .from("outbox")
      .select("template, subject, body")
      .eq("to_address", addedEmail)
      .order("template", { ascending: true });
    expect(emails).toEqual([
      { template: "renewed", subject: renewed.subject, body: renewed.body },
      { template: "welcome", subject: welcome.subject, body: welcome.body },
    ]);

    const { data: audit, error: auditError } = await secret
      .from("audit_log")
      .select("action, details")
      .eq("target_person_id", personId)
      .order("action", { ascending: true });
    if (auditError) {
      throw auditError;
    }
    expect(audit?.map((row) => row.action).sort()).toEqual([
      "add_member",
      "record_consent",
      "record_payment",
      "record_payment",
      "set_end_date",
    ]);
    expect(audit?.map((row) => row.details).sort()).toEqual([
      addMemberConsentVersion,
      "Added by hand. Synthetic note.",
      "Bank transfer. Synthetic note.",
      "Correct the date. Synthetic note.",
      "Earlier manual amount. Synthetic note.",
    ]);
  });

  it("assigns a member number when the first recorded payment creates the membership", async () => {
    const bankId = "20000000-0000-4000-8000-000000000902";
    const bankEmail = "synthetic.m3.bank@example.com";
    execute(
      `insert into public.people (id, first_name, surname, best_alumnus) values ('${bankId}', 'Synthetic', 'Bank M3', true)`,
    );
    execute(
      `insert into public.emails (person_id, address, kind, is_primary) values ('${bankId}', '${bankEmail}', 'personal', true)`,
    );
    await recordPayment(admin, {
      personId: bankId,
      method: "bank_transfer",
      amount: 20,
      currency: "EUR",
      paidOn: "2026-12-05",
      bankReference: "SYN-M3-0020",
      endsAt: new Date(firstPeriod),
      note: "First bank payment. Synthetic note.",
    });
    const { data, error } = await secret
      .from("people")
      .select("member_number")
      .eq("id", bankId)
      .single();
    if (error) {
      throw error;
    }
    expect(data?.member_number).toBeGreaterThan(0);
    execute(`delete from public.payments where person_id = '${bankId}'`);
    execute(`delete from public.outbox where to_address = '${bankEmail}'`);
    execute(`delete from public.audit_log where target_person_id = '${bankId}'`);
    execute(`delete from public.people where id = '${bankId}'`);
  });
});

describe("new database functions", () => {
  it("lets anon call none of them", async () => {
    loadLocalEnv();
    const anon = publishableClient();
    const stripeCall = await anon.rpc("apply_stripe_event", {
      p_event_id: "evt_should_not_run",
      p_event_type: "other",
      p_person_id: null,
      p_customer_id: null,
      p_subscription_id: null,
      p_period_end: null,
      p_amount: null,
      p_currency: null,
      p_paid_on: null,
      p_invoice_id: null,
      p_welcome_subject: null,
      p_welcome_body: null,
      p_renewed_subject: null,
      p_renewed_body: null,
      p_ended_subject: null,
      p_ended_body: null,
    });
    const linkCall = await anon.rpc("link_auth_user", {
      p_person_id: pid(2),
      p_user_id: "40000000-0000-4000-8000-000000000099",
      p_email_id: "40000000-0000-4000-8000-000000000099",
    });
    const addCall = await anon.rpc("admin_add_member", {
      p_first_name: "Should Not",
      p_surname: "Exist",
      p_city: "Synthetic City",
      p_country: "Synthetic Country",
      p_birth_day: 1,
      p_birth_month: 1,
      p_email: "synthetic.m3.denied@example.com",
      p_best_alumnus: true,
      p_connection_note: null,
      p_ends_at: firstPeriod,
      p_note: "no",
      p_welcome_subject: "no",
      p_welcome_body: "no",
      p_consent_statement: "no",
      p_consent_version: "no",
    });
    expect(stripeCall.error).toBeTruthy();
    expect(linkCall.error).toBeTruthy();
    expect(addCall.error).toBeTruthy();

    const secret = secretClient();
    const { data } = await secret.from("emails").select("id").eq("address", "synthetic.m3.denied@example.com");
    expect(data).toEqual([]);
    const { count } = await secret
      .from("stripe_events")
      .select("id", { count: "exact", head: true })
      .eq("id", "evt_should_not_run");
    expect(count).toBe(0);
  });
});
