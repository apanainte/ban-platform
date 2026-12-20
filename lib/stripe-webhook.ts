import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import {
  membershipEndedEmail,
  renewedEmail,
  welcomeEmail,
} from "./messages";
import { parseStripeEvent, type InvoicePaid } from "./stripe-event";

export type SubscriptionCanceller = {
  cancelSubscription: (subscriptionId: string) => Promise<void>;
};

type ApplyResult = {
  duplicate?: boolean;
  cancel_subscription_ids?: string[];
};

export async function handleStripeWebhook(input: {
  rawBody: string;
  signature: string | null;
  webhookSecret: string | undefined;
  secret: SupabaseClient;
  stripe: Stripe;
  canceller: SubscriptionCanceller;
}): Promise<{ status: number; body: string }> {
  if (!input.webhookSecret || !input.signature) {
    return { status: 400, body: "Invalid signature." };
  }

  let event: Stripe.Event;
  try {
    event = input.stripe.webhooks.constructEvent(
      input.rawBody,
      input.signature,
      input.webhookSecret,
    );
  } catch {
    return { status: 400, body: "Invalid signature." };
  }

  const parsed = parseStripeEvent(event);
  if (
    parsed.kind === "store" &&
    (event.type === "invoice.paid" || event.type === "customer.subscription.deleted")
  ) {
    console.error("stripe event stored without a person", event.id, event.type);
  }
  if (parsed.kind === "invalid") {
    console.error("stripe event refused", parsed.reason);
    return {
      status: parsed.reason === "live mode event" ? 400 : 500,
      body: "Event was refused.",
    };
  }

  if (parsed.kind === "invoice.payment_failed") {
    // R43: no email of our own; Stripe writes to the member.
    const { error } = await input.secret.rpc("apply_renewal_payment_failed", {
      p_event_id: event.id,
      p_person_id: parsed.personId,
      p_subscription_id: parsed.subscriptionId,
      p_invoice_id: parsed.invoiceId,
      p_failed_at: parsed.failedAt.toISOString(),
      p_retrying: parsed.retrying,
    });
    if (error) {
      console.error("stripe event failed", error.message);
      return { status: 500, body: "Event was not applied." };
    }
    return { status: 200, body: "ok" };
  }

  // A person_id that is a valid UUID but not in people is treated like an
  // event that is not ours: stored with no person, logged, answered 200.
  const bodies = await emailBodies(input.secret, parsed);
  const known = bodies !== "unknown_person";
  if (!known) {
    console.error("stripe event stored for an unknown person", event.id, event.type);
  }
  const emails = known ? bodies : { welcome: null, renewed: null, ended: null };
  const personId = known ? personIdOf(parsed) : null;
  const { data, error } = await input.secret.rpc("apply_stripe_event", {
    p_event_id: event.id,
    p_event_type: event.type,
    p_person_id: personId,
    p_customer_id: customerIdOf(parsed),
    p_subscription_id: subscriptionIdOf(parsed),
    p_period_end: parsed.kind === "invoice.paid" ? parsed.periodEnd.toISOString() : null,
    p_amount: parsed.kind === "invoice.paid" ? parsed.amount : null,
    p_currency: parsed.kind === "invoice.paid" ? parsed.currency : null,
    p_paid_on: parsed.kind === "invoice.paid" ? parsed.paidOn : null,
    p_invoice_id: parsed.kind === "invoice.paid" ? parsed.invoiceId : null,
    p_welcome_subject: emails.welcome?.subject ?? null,
    p_welcome_body: emails.welcome?.body ?? null,
    p_renewed_subject: emails.renewed?.subject ?? null,
    p_renewed_body: emails.renewed?.body ?? null,
    p_ended_subject: emails.ended?.subject ?? null,
    p_ended_body: emails.ended?.body ?? null,
  });

  if (error) {
    console.error("stripe event failed", error.message);
    return { status: 500, body: "Event was not applied." };
  }

  // R43: a paid invoice ends the retries for that invoice, an ended
  // subscription for that subscription only. Also on a repeated event, so a
  // retry by Stripe finishes the job.
  if (personId && (parsed.kind === "invoice.paid" || parsed.kind === "customer.subscription.deleted")) {
    const { error: retryError } = await input.secret.rpc("stop_renewal_retry", {
      p_person_id: personId,
      p_subscription_id: parsed.subscriptionId,
      p_invoice_id: parsed.kind === "invoice.paid" ? parsed.invoiceId : null,
    });
    if (retryError) {
      console.error("stripe event failed", retryError.message);
      return { status: 500, body: "Event was not applied." };
    }
  }

  const result = (data ?? {}) as ApplyResult;
  const ids = Array.isArray(result.cancel_subscription_ids)
    ? result.cancel_subscription_ids.filter((id) => typeof id === "string" && id.length > 0)
    : [];
  try {
    for (const id of ids) {
      await input.canceller.cancelSubscription(id);
      const { error: clearError } = await input.secret.rpc("clear_pending_subscription_cancel", {
        p_person_id: personId,
        p_subscription_id: id,
      });
      if (clearError) {
        throw clearError;
      }
    }
  } catch (cancelError) {
    console.error(
      "stripe cancel failed",
      cancelError instanceof Error ? cancelError.message : "error",
    );
    return { status: 500, body: "Event was not applied." };
  }

  return { status: 200, body: "ok" };
}

async function emailBodies(
  secret: SupabaseClient,
  parsed: ReturnType<typeof parseStripeEvent>,
): Promise<
  | {
      welcome: { subject: string; body: string } | null;
      renewed: { subject: string; body: string } | null;
      ended: { subject: string; body: string } | null;
    }
  | "unknown_person"
> {
  const personId = personIdOf(parsed);
  if (!personId || (parsed.kind !== "invoice.paid" && parsed.kind !== "customer.subscription.deleted")) {
    return { welcome: null, renewed: null, ended: null };
  }

  const { data: person, error } = await secret
    .from("people")
    .select("first_name")
    .eq("id", personId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!person) {
    return "unknown_person";
  }

  const { data: membership, error: membershipError } = await secret
    .from("memberships")
    .select("ends_at")
    .eq("person_id", personId)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (membershipError) {
    throw membershipError;
  }

  const proposedEnd = parsed.kind === "invoice.paid" ? parsed.periodEnd : null;
  const currentEnd = membership?.ends_at ? new Date(membership.ends_at) : null;
  const endedOn = currentEnd ?? proposedEnd;

  return {
    welcome: proposedEnd ? welcomeEmail(person.first_name, proposedEnd) : null,
    renewed: proposedEnd ? renewedEmail(person.first_name, proposedEnd) : null,
    ended: endedOn ? membershipEndedEmail(person.first_name, endedOn) : null,
  };
}

function personIdOf(parsed: ReturnType<typeof parseStripeEvent>): string | null {
  if (parsed.kind === "invoice.paid" || parsed.kind === "customer.subscription.deleted") {
    return parsed.personId;
  }
  if (parsed.kind === "checkout.session.completed") {
    return parsed.personId;
  }
  return null;
}

function customerIdOf(parsed: ReturnType<typeof parseStripeEvent>): string | null {
  if (parsed.kind === "invoice.paid" || parsed.kind === "checkout.session.completed") {
    return parsed.customerId;
  }
  return null;
}

function subscriptionIdOf(parsed: ReturnType<typeof parseStripeEvent>): string | null {
  if (
    parsed.kind === "invoice.paid" ||
    parsed.kind === "checkout.session.completed" ||
    parsed.kind === "customer.subscription.deleted"
  ) {
    return parsed.subscriptionId;
  }
  return null;
}

export type { InvoicePaid };
