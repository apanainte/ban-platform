import { describe, expect, it } from "vitest";
import { canStartCheckout, createMembershipCheckout, priceLookupKey, type CheckoutClient } from "./checkout";
import type { GateState } from "./person-state";
import type { PersonSession } from "./read-person-state";

const personId = "20000000-0000-4000-8000-000000000005";
const siteUrl = "http://members.example";

function session(state: GateState): PersonSession {
  return {
    signedIn: true,
    userId: "user-1",
    personId,
    fullName: "Synthetic Person 05",
    email: "synthetic.person.05@example.com",
    isAdmin: false,
    state,
    endsAt:
      state === "active" || state === "expired" ? new Date("2026-12-04T00:00:00.000Z") : null,
  };
}

function fakeStripe(prices: { id: string }[] = [{ id: "price_from_lookup" }]) {
  const calls = {
    list: [] as unknown[],
    create: [] as unknown[],
  };
  const stripe: CheckoutClient = {
    prices: {
      async list(params) {
        calls.list.push(params);
        return { data: prices };
      },
    },
    checkout: {
      sessions: {
        async create(params) {
          calls.create.push(params);
          return { url: "https://checkout.stripe.test/c/session" };
        },
      },
    },
  };
  return { stripe, calls };
}

describe("createMembershipCheckout", () => {
  it("refuses every state except accepted and expired, and does not call Stripe", async () => {
    const refused: PersonSession[] = [
      { signedIn: false },
      session("applied"),
      session("rejected"),
      session("active"),
      session("suspended"),
      session("cancelled"),
    ];
    for (const current of refused) {
      const { stripe, calls } = fakeStripe();
      await expect(
        createMembershipCheckout({
          session: current,
          stripe,
          siteUrl,
          customerId: "cus_should_not_be_used",
        }),
      ).resolves.toEqual({ ok: false });
      expect(calls.list).toEqual([]);
      expect(calls.create).toEqual([]);
      expect(canStartCheckout(current)).toBe(false);
    }
    expect(canStartCheckout(session("accepted"))).toBe(true);
    expect(canStartCheckout(session("expired"))).toBe(true);
  });

  it("opens Checkout for an accepted person with the lookup key, metadata and return URLs", async () => {
    const { stripe, calls } = fakeStripe();
    const result = await createMembershipCheckout({
      session: session("accepted"),
      stripe,
      siteUrl: `${siteUrl}/`,
      customerId: null,
    });
    expect(result).toEqual({ ok: true, url: "https://checkout.stripe.test/c/session" });
    expect(calls.list).toEqual([{ lookup_keys: [priceLookupKey], active: true, limit: 1 }]);
    expect(calls.create).toEqual([
      {
        mode: "subscription",
        client_reference_id: personId,
        customer_email: "synthetic.person.05@example.com",
        line_items: [{ price: "price_from_lookup", quantity: 1 }],
        success_url: `${siteUrl}/pay/success`,
        cancel_url: `${siteUrl}/pay/cancelled`,
        subscription_data: { metadata: { person_id: personId } },
      },
    ]);
  });

  it("reuses the stored Stripe customer for an expired member", async () => {
    const { stripe, calls } = fakeStripe();
    await createMembershipCheckout({
      session: session("expired"),
      stripe,
      siteUrl,
      customerId: "cus_synthetic_08",
    });
    expect(calls.create[0]).toMatchObject({
      customer: "cus_synthetic_08",
      client_reference_id: personId,
    });
    expect(calls.create[0]).not.toHaveProperty("customer_email");
  });

  it("fails with a clear message when the lookup key is missing and creates no session", async () => {
    const { stripe, calls } = fakeStripe([]);
    await expect(
      createMembershipCheckout({
        session: session("accepted"),
        stripe,
        siteUrl,
        customerId: null,
      }),
    ).rejects.toThrow(`No Stripe price with lookup key ${priceLookupKey}.`);
    expect(calls.create).toEqual([]);
  });
});
