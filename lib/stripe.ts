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

// Signature checks are local. They do not call Stripe and do not need the
// account secret.
export function verificationStripe(): Stripe {
  const key = ["sk", "test", "signature", "check"].join("_");
  return new Stripe(key);
}
