import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import { expect, test } from "./fixtures";
import { accept, applicant, apply, db, expectOutbox, personIdOf, signIn } from "./helpers";

// MT-04 (R5, R7). The part before paying needs nothing from Stripe. The
// payment needs a Stripe test key (sk_test_) and reaches Stripe's test mode
// only: the test opens the real Checkout page twice, then pays by the
// Stripe API with the test card pm_card_visa, and delivers that real
// invoice to the local webhook, signed with the local STRIPE_WEBHOOK_SECRET.
// Stripe itself can't reach 127.0.0.1, so this stands in for its delivery.
const stripeKey = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";

test("MT-04: an accepted person sees only Pay, opens one Checkout, pays and becomes a member", async ({
  page,
  admin,
}) => {
  const person = applicant("mt04");
  await apply(page, person);
  await accept(admin, person.email);

  await signIn(page, person.email);
  await expect(page).toHaveURL(/\/pay$/);
  await expect(page.getByRole("button", { name: "Pay the yearly fee" })).toBeVisible();
  for (const path of ["/members", "/members/account", "/status"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/pay$/);
  }

  test.skip(
    !stripeKey.startsWith("sk_test_") || !webhookSecret,
    "The payment needs STRIPE_SECRET_KEY (sk_test_) and STRIPE_WEBHOOK_SECRET.",
  );

  await page.getByRole("button", { name: "Pay the yearly fee" }).click();
  await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, { timeout: 30_000 });
  const firstCheckout = page.url();
  await page.goto("/pay");
  await page.getByRole("button", { name: "Pay the yearly fee" }).click();
  await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, { timeout: 30_000 });
  expect(sessionIdOf(page.url())).toBe(sessionIdOf(firstCheckout));

  const personId = await personIdOf(person.email);
  await payByApi(personId);

  await page.goto("/members/account/membership");
  await expect(page).toHaveURL(/\/members\/account\/membership$/);
  const inAYear = new Date();
  inAYear.setUTCFullYear(inAYear.getUTCFullYear() + 1);
  await expect(page.getByText(/You are a member until/)).toContainText(String(inAYear.getUTCFullYear()));
  await expectOutbox(person.email, "welcome");

  await expect(page.locator('dt:text-is("Member number") + dd')).toHaveText(/^\d+$/);
});

function sessionIdOf(url: string): string {
  return url.match(/cs_test_[A-Za-z0-9]+/)?.[0] ?? url;
}

async function payByApi(personId: string): Promise<void> {
  const stripe = new Stripe(stripeKey);
  const { data: person, error } = await db()
    .from("people")
    .select("stripe_customer_id")
    .eq("id", personId)
    .single();
  if (error || !person.stripe_customer_id) {
    throw error ?? new Error("The Pay click stored no Stripe customer");
  }
  const customer = person.stripe_customer_id as string;

  // The open Checkout session is closed, as if the person had paid there.
  for (const session of (await stripe.checkout.sessions.list({ customer, status: "open" })).data) {
    await stripe.checkout.sessions.expire(session.id);
  }

  const price = (await stripe.prices.list({ lookup_keys: ["ban_yearly"], active: true })).data[0];
  if (!price) {
    throw new Error("Price ban_yearly is missing: run npm run stripe:setup");
  }
  const card = await stripe.paymentMethods.attach("pm_card_visa", { customer });
  const subscription = await stripe.subscriptions.create({
    customer,
    items: [{ price: price.id }],
    default_payment_method: card.id,
    metadata: { person_id: personId },
  });
  const invoiceId =
    typeof subscription.latest_invoice === "string"
      ? subscription.latest_invoice
      : subscription.latest_invoice?.id;
  if (!invoiceId) {
    throw new Error("The subscription has no invoice");
  }
  const invoice = await stripe.invoices.retrieve(invoiceId);
  expect(invoice.status).toBe("paid");

  const payload = JSON.stringify({
    id: `evt_e2e_${randomUUID().replaceAll("-", "")}`,
    object: "event",
    type: "invoice.paid",
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    data: { object: invoice },
  });
  const response = await fetch("http://127.0.0.1:3000/api/stripe/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "stripe-signature": stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret }),
    },
    body: payload,
  });
  expect(response.status).toBe(200);
}
