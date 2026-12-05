import Stripe from "stripe";
import { assertStripeTestKey } from "../lib/stripe.ts";

const productName = "BAN membership";
const lookupKey = "ban_yearly";

// Andrei runs this once with a test key. It creates the yearly price only
// when that lookup key is not already in the account.
async function main(): Promise<void> {
  const stripe = new Stripe(assertStripeTestKey(process.env.STRIPE_SECRET_KEY));
  const existing = await stripe.prices.list({
    lookup_keys: [lookupKey],
    active: true,
    limit: 1,
  });
  if (existing.data[0]) {
    console.log(`Price ${lookupKey} already exists (${existing.data[0].id}).`);
    return;
  }

  const product = await findOrCreateProduct(stripe);
  const price = await stripe.prices.create({
    product: product.id,
    currency: "eur",
    unit_amount: 1000,
    recurring: { interval: "year" },
    lookup_key: lookupKey,
  });
  console.log(`Created ${productName} (${product.id}) and ${lookupKey} (${price.id}).`);
}

async function findOrCreateProduct(stripe: Stripe): Promise<Stripe.Product> {
  const listed = await stripe.products.list({ active: true, limit: 100 });
  const found = listed.data.find((product) => product.name === productName);
  if (found) {
    return found;
  }
  return stripe.products.create({ name: productName });
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "stripe setup failed";
  console.error(message);
  process.exit(1);
});
