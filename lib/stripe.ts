import Stripe from "stripe";

const testPrefix = "sk_test_";

// Read the secret only when a Stripe call is about to start. A live key
// is refused before the client is constructed.
export function assertStripeTestKey(key: string | undefined): string {
  const value = key?.trim() ?? "";
  if (!value.startsWith(testPrefix)) {
    throw new Error("STRIPE_SECRET_KEY must start with sk_test_.");
  }
  return value;
}

export function createStripe(): Stripe {
  return new Stripe(assertStripeTestKey(process.env.STRIPE_SECRET_KEY));
}

export const finishedSubscription: ReadonlySet<string> = new Set(["canceled", "incomplete_expired"]);

// A renewal must not fail because the previous subscription is already gone.
export async function cancelLiveSubscription(
  stripe: {
    subscriptions: {
      retrieve: (id: string) => Promise<{ status: string }>;
      cancel: (id: string) => Promise<unknown>;
    };
  },
  subscriptionId: string,
): Promise<void> {
  let status: string;
  try {
    const current = await stripe.subscriptions.retrieve(subscriptionId);
    status = current.status;
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "resource_missing") {
      return;
    }
    throw error;
  }
  if (finishedSubscription.has(status)) {
    return;
  }
  await stripe.subscriptions.cancel(subscriptionId);
}

// The two calls a cancellation needs, so a test can pass a fake.
export type SubscriptionClient = {
  subscriptions: {
    list: (params: {
      customer: string;
      status: "all";
      limit: number;
      starting_after?: string;
    }) => Promise<{ data: { id: string; status: string }[]; has_more: boolean }>;
    cancel: (id: string) => Promise<unknown>;
  };
};

export function subscriptionClient(stripe: Stripe): SubscriptionClient {
  return {
    subscriptions: {
      list: (params) => stripe.subscriptions.list(params),
      cancel: (id) => stripe.subscriptions.cancel(id),
    },
  };
}

export async function cancelCustomerSubscriptions(
  stripe: SubscriptionClient,
  customerIds: string[],
): Promise<string[]> {
  const cancelled: string[] = [];
  for (const customer of new Set(customerIds)) {
    let startingAfter: string | undefined;
    do {
      const page = await stripe.subscriptions.list({
        customer,
        status: "all",
        limit: 100,
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      });
      for (const subscription of page.data) {
        if (!finishedSubscription.has(subscription.status)) {
          await stripe.subscriptions.cancel(subscription.id);
          cancelled.push(subscription.id);
        }
      }
      startingAfter = page.has_more ? page.data.at(-1)?.id : undefined;
    } while (startingAfter);
  }
  return cancelled;
}

export type StripeFirstResult = "done" | "stripe_failed" | "write_failed";

// Account deletion (R13) and suspending (R19) run in this order. Stripe
// first: every live subscription of the stored customers is cancelled at
// once, with no refund. If Stripe fails, the database is not touched. The
// Stripe client is made only when there is a customer, so a person who
// never paid through Stripe needs no Stripe key.
export async function cancelRenewalsThen(input: {
  what: string;
  customerIds: string[];
  stripe: () => SubscriptionClient;
  write: () => PromiseLike<{ error: { message: string } | null }>;
}): Promise<StripeFirstResult> {
  if (input.customerIds.length > 0) {
    try {
      await cancelCustomerSubscriptions(input.stripe(), input.customerIds);
    } catch (error) {
      console.error(`${input.what}: stripe failed`, error instanceof Error ? error.message : "error");
      return "stripe_failed";
    }
  }
  const { error } = await input.write();
  if (error) {
    console.error(`${input.what} failed`, error.message);
    return "write_failed";
  }
  return "done";
}

// Signature checks are local. They do not call Stripe and do not need the
// account secret.
export function verificationStripe(): Stripe {
  const key = ["sk", "test", "signature", "check"].join("_");
  return new Stripe(key);
}
