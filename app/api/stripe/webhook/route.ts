import { after } from "next/server";
import { sendPendingOutbox } from "@/lib/outbox-mailer";
import { handleStripeWebhook } from "@/lib/stripe-webhook";
import { cancelLiveSubscription, createStripe, verificationStripe } from "@/lib/stripe";
import { createSecretClient } from "@/lib/supabase-secret";

export async function POST(request: Request) {
  after(sendPendingOutbox);
  const rawBody = await request.text();
  const result = await handleStripeWebhook({
    rawBody,
    signature: request.headers.get("stripe-signature"),
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
    secret: createSecretClient(),
    stripe: verificationStripe(),
    canceller: {
      async cancelSubscription(subscriptionId) {
        await cancelLiveSubscription(createStripe(), subscriptionId);
      },
    },
  });
  return new Response(result.body, { status: result.status });
}
