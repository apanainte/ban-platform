import type { PersonSession } from "./read-person-state";

export const priceLookupKey = "ban_yearly";

export type CheckoutClient = {
  prices: {
    list: (params: {
      lookup_keys: string[];
      active?: boolean;
      limit?: number;
    }) => Promise<{ data: { id: string }[] }>;
  };
  checkout: {
    sessions: {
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
}): Promise<{ ok: true; url: string } | { ok: false }> {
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

  const siteUrl = input.siteUrl.replace(/\/$/, "");
  const session = await input.stripe.checkout.sessions.create({
    mode: "subscription",
    client_reference_id: input.session.personId,
    ...(input.customerId
      ? { customer: input.customerId }
      : { customer_email: input.session.email }),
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

  return { ok: true, url: session.url };
}
