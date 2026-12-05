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

// Signature checks are local. They do not call Stripe and do not need the
// account secret.
export function verificationStripe(): Stripe {
  const key = ["sk", "test", "signature", "check"].join("_");
  return new Stripe(key);
}
