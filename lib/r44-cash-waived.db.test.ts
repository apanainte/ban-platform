import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadIncome } from "./admin-dashboard";
import { loadPayments } from "./admin-member-page";
import { recordPayment } from "./admin-membership";
import { renewedEmail } from "./messages";
import {
  deleteSessionAuthUsersSql,
  execute,
  loadLocalEnv,
  secretClient,
  signIn,
} from "./db-test-helpers";

// R44: cash and waived payments. Synthetic people 931 to 933.
const admin = pid(931);
const cashMember = pid(932);
const waivedMember = pid(933);
const people = [admin, cashMember, waivedMember];

function pid(n: number): string {
  return `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

function cleanUp(): void {
  const ids = people.map((id) => `'${id}'`).join(", ");
  execute(`
    delete from public.audit_log where actor_id in (${ids}) or target_person_id in (${ids});
    delete from public.outbox where person_id in (${ids});
    delete from public.payments where person_id in (${ids});
    ${deleteSessionAuthUsersSql(ids)}
    delete from public.people where id in (${ids});
  `);
}

describe("cash and waived payments (R44)", () => {
  let secret: SupabaseClient;
  let adminSession: SupabaseClient;

  beforeAll(async () => {
    loadLocalEnv();
    cleanUp();
    execute(`
      insert into public.people (id, first_name, surname, best_alumnus) values
        ('${admin}', 'Synthetic', 'R44 Admin', true),
        ('${cashMember}', 'Synthetic', 'R44 Cash', true),
        ('${waivedMember}', 'Synthetic', 'R44 Waived', true);
      insert into public.emails (person_id, address, kind, is_primary) values
        ('${admin}', 'synthetic.r44.admin@example.com', 'personal', true),
        ('${cashMember}', 'synthetic.r44.cash@example.com', 'personal', true),
        ('${waivedMember}', 'synthetic.r44.waived@example.com', 'personal', true);
      insert into public.roles (person_id, role) values ('${admin}', 'admin');
      insert into public.memberships (person_id, status, started_at, ends_at, source, note) values
        ('${admin}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'r44'),
        ('${cashMember}', 'member', '2026-01-10', '2027-01-10', 'manual', 'r44'),
        ('${waivedMember}', 'member', '2026-01-10', '2027-01-10', 'manual', 'r44');
    `);
    secret = secretClient();
    adminSession = (
      await signIn(secret, "synthetic.r44.admin@example.com", admin)
    ).session;
  });

  afterAll(() => {
    cleanUp();
  });

  async function paymentsOf(personId: string) {
    const { data, error } = await secret
      .from("payments")
      .select("method, amount, bank_reference")
      .eq("person_id", personId);
    if (error) {
      throw error;
    }
    return (data ?? []).map((row) => ({ ...row, amount: Number(row.amount) }));
  }

  async function endOf(personId: string): Promise<string> {
    const { data } = await secret
      .from("memberships")
      .select("ends_at")
      .eq("person_id", personId)
      .single();
    return new Date(data?.ends_at ?? "").toISOString();
  }

  it("records a cash payment without a bank reference, moves the end date, emails and audits", async () => {
    const endsAt = new Date("2028-01-10T00:00:00.000Z");
    await recordPayment(adminSession, {
      personId: cashMember,
      method: "cash",
      amount: 10,
      currency: "EUR",
      paidOn: "2026-12-12",
      bankReference: "IGNORED-FOR-CASH",
      endsAt,
      note: "Paid in cash at an event. Synthetic note.",
    });
    expect(await paymentsOf(cashMember)).toEqual([
      { method: "cash", amount: 10, bank_reference: null },
    ]);
    expect(await endOf(cashMember)).toBe(endsAt.toISOString());
    const renewed = renewedEmail("Synthetic", endsAt);
    const { data: emails } = await secret
      .from("outbox")
      .select("template, subject")
      .eq("person_id", cashMember);
    expect(emails).toEqual([{ template: "renewed", subject: renewed.subject }]);
    const { data: audit } = await secret
      .from("audit_log")
      .select("actor_id, action, details")
      .eq("target_person_id", cashMember);
    expect(audit).toEqual([
      {
        actor_id: admin,
        action: "record_payment",
        details: "Paid in cash at an event. Synthetic note.",
      },
    ]);
  });

  it("records a waived year as €0 and refuses a waived payment with an amount", async () => {
    await expect(
      recordPayment(adminSession, {
        personId: waivedMember,
        method: "waived",
        amount: 10,
        currency: "EUR",
        paidOn: "2026-12-12",
        bankReference: "",
        endsAt: new Date("2028-01-10T00:00:00.000Z"),
        note: "Honorary member. Synthetic note.",
      }),
    ).rejects.toThrow(/waived amount must be 0/);
    // The database refuses it too, whoever calls it.
    const refused = await adminSession.rpc("admin_record_payment", {
      p_person_id: waivedMember,
      p_method: "waived",
      p_amount: 5,
      p_currency: "EUR",
      p_paid_on: "2026-12-12",
      p_bank_reference: "",
      p_ends_at: "2028-01-10T00:00:00.000Z",
      p_note: "Synthetic note.",
      p_welcome_subject: "s",
      p_welcome_body: "b",
      p_renewed_subject: "s",
      p_renewed_body: "b",
    });
    expect(refused.error?.message).toBe("waived amount must be 0");
    expect(await paymentsOf(waivedMember)).toEqual([]);

    // A waiver needs a note, like any payment recorded by hand.
    await expect(
      recordPayment(adminSession, {
        personId: waivedMember,
        method: "waived",
        amount: 0,
        currency: "EUR",
        paidOn: "2026-12-12",
        bankReference: "",
        endsAt: new Date("2028-01-10T00:00:00.000Z"),
        note: "  ",
      }),
    ).rejects.toThrow(/note required/);
    const noNote = await adminSession.rpc("admin_record_payment", {
      p_person_id: waivedMember,
      p_method: "waived",
      p_amount: 0,
      p_currency: "EUR",
      p_paid_on: "2026-12-12",
      p_bank_reference: "",
      p_ends_at: "2028-01-10T00:00:00.000Z",
      p_note: "",
      p_welcome_subject: "s",
      p_welcome_body: "b",
      p_renewed_subject: "s",
      p_renewed_body: "b",
    });
    expect(noNote.error?.message).toBe("note required");
    expect(await paymentsOf(waivedMember)).toEqual([]);

    const endsAt = new Date("2028-01-10T00:00:00.000Z");
    await recordPayment(adminSession, {
      personId: waivedMember,
      method: "waived",
      amount: 0,
      currency: "EUR",
      paidOn: "2026-12-12",
      bankReference: "",
      endsAt,
      note: "Honorary member. Synthetic note.",
    });
    expect(await paymentsOf(waivedMember)).toEqual([
      { method: "waived", amount: 0, bank_reference: null },
    ]);
    // The member page shows it as a payment of 0.
    expect(await loadPayments(adminSession, waivedMember)).toEqual([
      {
        paidOn: "2026-12-12",
        amount: "0.00",
        currency: "EUR",
        method: "waived",
        bankReference: null,
      },
    ]);
    expect(await endOf(waivedMember)).toBe(endsAt.toISOString());
    const { data: audit } = await secret
      .from("audit_log")
      .select("action")
      .eq("target_person_id", waivedMember);
    expect(audit).toEqual([{ action: "record_payment" }]);
  });

  it("refuses a waived row with money, or a cash row with a bank reference, in the table itself", async () => {
    const waivedWithMoney = await secret
      .from("payments")
      .insert({
        person_id: waivedMember,
        method: "waived",
        amount: 1,
        currency: "EUR",
        paid_on: "2026-12-12",
      });
    expect(waivedWithMoney.error?.message).toMatch(
      /payments_method_fields_check/,
    );
    const cashWithReference = await secret.from("payments").insert({
      person_id: cashMember,
      method: "cash",
      amount: 10,
      currency: "EUR",
      paid_on: "2026-12-12",
      bank_reference: "REF",
    });
    expect(cashWithReference.error?.message).toMatch(
      /payments_method_fields_check/,
    );
  });

  it("counts cash as income and leaves waived years out", async () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    // Every EUR payment in the window, without any filter on the method.
    const { data } = await secret
      .from("payments")
      .select("method")
      .eq("currency", "EUR")
      .gte("paid_on", "2025-12-21")
      .lte("paid_on", "2026-12-20");
    const all = data ?? [];
    expect(all.filter((row) => row.method === "waived")).toHaveLength(1);
    expect(all.some((row) => row.method === "cash")).toBe(true);
    const income = await loadIncome(adminSession, now);
    const eur = income.find((total) => total.currency === "EUR");
    // All of them except the one waived year; the cash payment counts.
    expect(eur?.payments).toBe(all.length - 1);
  });
});
