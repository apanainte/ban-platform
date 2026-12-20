import { describe, expect, it } from "vitest";
import { assertStripeTestKey, cancelLiveSubscription } from "./stripe";
import { centsToAmount, parseStripeEvent } from "./stripe-event";

function shaped(parts: string[]): string {
  return parts.join("_");
}

describe("assertStripeTestKey", () => {
  it("refuses a missing key and a live key, and keeps a test key", () => {
    expect(() => assertStripeTestKey(undefined)).toThrow(/sk_test_/);
    expect(() => assertStripeTestKey("")).toThrow(/sk_test_/);
    expect(() => assertStripeTestKey(shaped(["sk", "live", "nope"]))).toThrow(/sk_test_/);
    const testKey = shaped(["sk", "test", "example"]);
    expect(assertStripeTestKey(`  ${testKey}  `)).toBe(testKey);
  });
});

describe("cancelLiveSubscription", () => {
  it("skips a subscription Stripe has already cancelled", async () => {
    const calls: string[] = [];
    await cancelLiveSubscription(
      {
        subscriptions: {
          async retrieve() {
            return { status: "canceled" };
          },
          async cancel(id) {
            calls.push(id);
            return {};
          },
        },
      },
      "sub_old",
    );
    await cancelLiveSubscription(
      {
        subscriptions: {
          async retrieve() {
            const error = new Error("missing") as Error & { code: string };
            error.code = "resource_missing";
            throw error;
          },
          async cancel(id) {
            calls.push(id);
            return {};
          },
        },
      },
      "sub_gone",
    );
    expect(calls).toEqual([]);
  });
});

describe("parseStripeEvent", () => {
  const personId = "20000000-0000-4000-8000-000000000005";
  const periodEnd = Date.parse("2027-12-05T00:00:00.000Z") / 1000;

  it("reads the current invoice shape, which has no payment intent", () => {
    const parsed = parseStripeEvent({
      id: "evt_1",
      type: "invoice.paid",
      livemode: false,
      data: {
        object: {
          id: "in_1",
          object: "invoice",
          customer: "cus_1",
          currency: "eur",
          amount_paid: 979,
          status_transitions: { paid_at: periodEnd },
          parent: {
            type: "subscription_details",
            subscription_details: {
              subscription: "sub_1",
              metadata: { person_id: personId },
            },
          },
          lines: { data: [{ period: { end: periodEnd } }] },
        },
      },
    });
    expect(parsed).toMatchObject({
      kind: "invoice.paid",
      personId,
      customerId: "cus_1",
      subscriptionId: "sub_1",
      amount: "9.79",
      currency: "EUR",
      paidOn: "2027-12-05",
      invoiceId: "in_1",
    });
    if (parsed.kind === "invoice.paid") {
      expect(parsed.periodEnd.toISOString()).toBe("2027-12-05T00:00:00.000Z");
    }
    expect(centsToAmount(1000)).toBe("10.00");
  });

  it("reads an older invoice that still carries subscription metadata at the top", () => {
    const parsed = parseStripeEvent({
      type: "invoice.paid",
      data: {
        object: {
          id: "in_old",
          customer: { id: "cus_old" },
          currency: "eur",
          amount_paid: 1000,
          created: periodEnd,
          period_end: periodEnd,
          subscription: "sub_old",
          subscription_details: { metadata: { person_id: personId } },
        },
      },
    });
    expect(parsed).toMatchObject({
      kind: "invoice.paid",
      personId,
      customerId: "cus_old",
      subscriptionId: "sub_old",
      amount: "10.00",
    });
  });

  it("stores an invoice or a deleted subscription that has no person id", () => {
    expect(
      parseStripeEvent({
        type: "invoice.paid",
        data: { object: { id: "in_other", currency: "eur", amount_paid: 1000 } },
      }),
    ).toEqual({ kind: "store" });
    expect(
      parseStripeEvent({
        type: "invoice.paid",
        data: {
          object: {
            id: "in_bad",
            parent: {
              subscription_details: { metadata: { person_id: "not-a-uuid" } },
            },
          },
        },
      }),
    ).toEqual({ kind: "store" });
    expect(
      parseStripeEvent({
        type: "customer.subscription.deleted",
        data: { object: { id: "sub_other", metadata: {} } },
      }),
    ).toEqual({ kind: "store" });
  });

  it("stores any other event and refuses live mode", () => {
    expect(parseStripeEvent({ type: "invoice.payment_failed", data: { object: { id: "in_x" } } })).toEqual({
      kind: "store",
    });
    expect(
      parseStripeEvent({ type: "invoice.paid", livemode: true, data: { object: { id: "in_live" } } }),
    ).toEqual({ kind: "invalid", reason: "live mode event" });
  });
});

// R43: a failed yearly renewal.
describe("parseStripeEvent for invoice.payment_failed", () => {
  const person = "20000000-0000-4000-8000-000000000941";
  const invoice = (extra: Record<string, unknown>) => ({
    id: "in_fail",
    billing_reason: "subscription_cycle",
    next_payment_attempt: 1797000000,
    parent: { subscription_details: { subscription: "sub_fail", metadata: { person_id: person } } },
    ...extra,
  });
  const failed = (object: Record<string, unknown>) => ({
    id: "evt_fail",
    type: "invoice.payment_failed",
    created: 1796000000,
    livemode: false,
    data: { object },
  });

  it("reads a renewal that Stripe will retry", () => {
    expect(parseStripeEvent(failed(invoice({})))).toEqual({
      kind: "invoice.payment_failed",
      personId: person,
      subscriptionId: "sub_fail",
      invoiceId: "in_fail",
      failedAt: new Date(1796000000 * 1000),
      retrying: true,
    });
  });

  it("marks the last try, when Stripe names no next attempt", () => {
    const parsed = parseStripeEvent(failed(invoice({ next_payment_attempt: null })));
    expect(parsed).toMatchObject({ kind: "invoice.payment_failed", retrying: false });
  });

  it("only stores a failed first payment or an invoice that is not ours", () => {
    expect(parseStripeEvent(failed(invoice({ billing_reason: "subscription_create" })))).toEqual({ kind: "store" });
    expect(parseStripeEvent(failed(invoice({ parent: null })))).toEqual({ kind: "store" });
  });

  it("refuses a renewal without its subscription or the event time", () => {
    expect(
      parseStripeEvent(failed(invoice({ parent: { subscription_details: { metadata: { person_id: person } } } }))),
    ).toEqual({ kind: "invalid", reason: "invoice is incomplete" });
    const noTime: { created?: number } = failed(invoice({}));
    delete noTime.created;
    expect(parseStripeEvent(noTime)).toEqual({ kind: "invalid", reason: "invoice is incomplete" });
  });
});
