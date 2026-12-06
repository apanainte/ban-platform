import type { PersonSession } from "./read-person-state";

export const priceLookupKey = "ban_yearly";

// past_due is a failed renewal Stripe is still retrying. The person is
// expired and must be able to pay again. The new invoice cancels that
// subscription the same way as any replaced one.
const blockingSubscription = new Set(["active", "trialing", "incomplete"]);

export type CheckoutResult =
  | { ok: true; url: string; customerId: string; customerCreated: boolean }
  | { ok: false; pending: true; customerId: string; customerCreated: boolean }
  | { ok: false };

export type CheckoutClient = {
  prices: {
    list: (params: {
      lookup_keys: string[];
      active?: boolean;
      limit?: number;
    }) => Promise<{ data: { id: string }[] }>;
  };
  customers: {
    create: (params: {
      email?: string;
      metadata: { person_id: string };
    }) => Promise<{ id: string }>;
  };
  subscriptions: {
    list: (params: {
      customer: string;
      status: "all";
      limit: number;
    }) => Promise<{ data: { status: string }[] }>;
  };
  checkout: {
    sessions: {
      list: (params: { customer: string; limit: number }) => Promise<{
        data: { status: string | null; url: string | null }[];
      }>;
      create: (params: CheckoutParams) => Promise<{ url: string | null }>;
    };
  };
};

export type CheckoutParams = {
  mode: "subscription";
  client_reference_id: string;
  customer?: string;
  customer_email?: string;
  line_items: { price: string; quantity: number }[];
  success_url: string;
  cancel_url: string;
  subscription_data: { metadata: { person_id: string } };
};

export function canStartCheckout(session: PersonSession): session is PersonSession & {
  signedIn: true;
  state: "accepted" | "expired";
} {
  return session.signedIn && (session.state === "accepted" || session.state === "expired");
}

// Only an accepted person or an expired member gets a Checkout session.
// Everyone else gets nothing, and Stripe is not called.
export async function createMembershipCheckout(input: {
  session: PersonSession;
  stripe: CheckoutClient;
  siteUrl: string;
  customerId: string | null;
}): Promise<CheckoutResult> {
  if (!canStartCheckout(input.session)) {
    return { ok: false };
  }

  const prices = await input.stripe.prices.list({
    lookup_keys: [priceLookupKey],
    active: true,
    limit: 1,
  });
  const priceId = prices.data[0]?.id;
  if (!priceId) {
    throw new Error(`No Stripe price with lookup key ${priceLookupKey}.`);
  }

  let customerId = input.customerId;
  let customerCreated = false;
  if (!customerId) {
    const customer = await input.stripe.customers.create({
      email: input.session.email,
      metadata: { person_id: input.session.personId },
    });
    customerId = customer.id;
    customerCreated = true;
  }

  const subscriptions = await input.stripe.subscriptions.list({
    customer: customerId,
    status: "all",
    limit: 20,
  });
  if (subscriptions.data.some((item) => blockingSubscription.has(item.status))) {
    return { ok: false, pending: true, customerId, customerCreated };
  }

  const openSessions = await input.stripe.checkout.sessions.list({
    customer: customerId,
    limit: 10,
  });
  const open = openSessions.data.find((item) => item.status === "open" && item.url);
  if (open?.url) {
    return { ok: true, url: open.url, customerId, customerCreated };
  }

  const siteUrl = input.siteUrl.replace(/\/$/, "");
  const session = await input.stripe.checkout.sessions.create({
    mode: "subscription",
    client_reference_id: input.session.personId,
    customer: customerId,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${siteUrl}/pay/success`,
    cancel_url: `${siteUrl}/pay/cancelled`,
    subscription_data: {
      metadata: { person_id: input.session.personId },
    },
  });

  if (!session.url) {
    throw new Error("Stripe Checkout did not return a URL.");
  }

  return { ok: true, url: session.url, customerId, customerCreated };
}
