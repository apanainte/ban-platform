// Reads the fields the webhook needs from a Stripe event. The current API
// keeps the subscription under invoice.parent. Older payloads keep it on
// invoice.subscription. Both are accepted. The invoice has no payment intent.

export type InvoicePaid = {
  kind: "invoice.paid";
  personId: string;
  customerId: string | null;
  subscriptionId: string | null;
  periodEnd: Date;
  amount: string;
  currency: string;
  paidOn: string;
  invoiceId: string;
};

export type CheckoutCompleted = {
  kind: "checkout.session.completed";
  personId: string | null;
  customerId: string | null;
  subscriptionId: string | null;
};

export type SubscriptionDeleted = {
  kind: "customer.subscription.deleted";
  personId: string;
  subscriptionId: string;
};

// R43: a yearly renewal whose payment failed. retrying is true while Stripe
// will try the card again (the invoice names its next attempt).
export type RenewalPaymentFailed = {
  kind: "invoice.payment_failed";
  personId: string;
  subscriptionId: string;
  invoiceId: string;
  failedAt: Date;
  retrying: boolean;
};

export type ParsedStripeEvent =
  | { kind: "store" }
  | { kind: "invalid"; reason: string }
  | InvoicePaid
  | CheckoutCompleted
  | SubscriptionDeleted
  | RenewalPaymentFailed;

type Json = Record<string, unknown>;

const personIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseStripeEvent(event: {
  id?: string;
  type?: string;
  created?: number;
  livemode?: boolean;
  data?: { object?: unknown };
}): ParsedStripeEvent {
  if (event.livemode === true) {
    return { kind: "invalid", reason: "live mode event" };
  }
  const object = asRecord(event.data?.object);
  if (!object) {
    return { kind: "invalid", reason: "missing object" };
  }

  if (event.type === "invoice.paid") {
    return parseInvoice(object);
  }
  if (event.type === "invoice.payment_failed") {
    return parsePaymentFailed(object, event.created);
  }
  if (event.type === "checkout.session.completed") {
    return {
      kind: "checkout.session.completed",
      personId: asPersonId(asText(object.client_reference_id)),
      customerId: asId(object.customer),
      subscriptionId: asId(object.subscription),
    };
  }
  if (event.type === "customer.subscription.deleted") {
    const personId = asPersonId(readMeta(object.metadata));
    const subscriptionId = asText(object.id);
    if (!personId) {
      return { kind: "store" };
    }
    if (!subscriptionId) {
      return { kind: "invalid", reason: "subscription is incomplete" };
    }
    return {
      kind: "customer.subscription.deleted",
      personId,
      subscriptionId,
    };
  }
  return { kind: "store" };
}

function parseInvoice(invoice: Json): ParsedStripeEvent {
  const personId = asPersonId(personIdFromInvoice(invoice));
  if (!personId) {
    return { kind: "store" };
  }
  const invoiceId = asText(invoice.id);
  const periodEnd = periodEndFromInvoice(invoice);
  const amountPaid = invoice.amount_paid;
  const currency = asText(invoice.currency)?.toUpperCase() ?? null;
  const paidOn = paidOnFromInvoice(invoice);
  if (!invoiceId || periodEnd === null || typeof amountPaid !== "number" || !currency || !paidOn) {
    return { kind: "invalid", reason: "invoice is incomplete" };
  }
  if (!/^[A-Z]{3}$/.test(currency) || amountPaid < 0) {
    return { kind: "invalid", reason: "invoice is incomplete" };
  }
  return {
    kind: "invoice.paid",
    personId,
    customerId: asId(invoice.customer),
    subscriptionId: subscriptionIdFromInvoice(invoice),
    periodEnd: new Date(periodEnd * 1000),
    amount: centsToAmount(amountPaid),
    currency,
    paidOn,
    invoiceId,
  };
}

function parsePaymentFailed(invoice: Json, created: number | undefined): ParsedStripeEvent {
  // Only a renewal counts. The first payment happens on the Checkout page,
  // where the member sees the failure and tries again.
  if (invoice.billing_reason !== "subscription_cycle") {
    return { kind: "store" };
  }
  const personId = asPersonId(personIdFromInvoice(invoice));
  if (!personId) {
    return { kind: "store" };
  }
  const subscriptionId = subscriptionIdFromInvoice(invoice);
  const invoiceId = asText(invoice.id);
  if (!subscriptionId || !invoiceId || typeof created !== "number") {
    return { kind: "invalid", reason: "invoice is incomplete" };
  }
  return {
    kind: "invoice.payment_failed",
    personId,
    subscriptionId,
    invoiceId,
    failedAt: new Date(created * 1000),
    retrying: typeof invoice.next_payment_attempt === "number",
  };
}

function personIdFromInvoice(invoice: Json): string | null {
  const parent = asRecord(invoice.parent);
  const fromParent = readMeta(asRecord(parent?.subscription_details)?.metadata);
  const fromLegacy = readMeta(asRecord(invoice.subscription_details)?.metadata);
  const fromInvoice = readMeta(invoice.metadata);
  return fromParent ?? fromLegacy ?? fromLineMetadata(invoice) ?? fromInvoice;
}

function subscriptionIdFromInvoice(invoice: Json): string | null {
  const parent = asRecord(invoice.parent);
  const fromParent = asId(asRecord(parent?.subscription_details)?.subscription);
  const fromLegacy = asId(invoice.subscription);
  return fromParent ?? fromLegacy ?? subscriptionIdFromLines(invoice);
}

function periodEndFromInvoice(invoice: Json): number | null {
  const lines = Array.isArray(asRecord(invoice.lines)?.data)
    ? (asRecord(invoice.lines)?.data as unknown[])
    : [];
  let latest: number | null = null;
  for (const line of lines) {
    const end = asRecord(asRecord(line)?.period)?.end;
    if (typeof end === "number" && (latest === null || end > latest)) {
      latest = end;
    }
  }
  if (latest !== null) {
    return latest;
  }
  return typeof invoice.period_end === "number" ? invoice.period_end : null;
}

function paidOnFromInvoice(invoice: Json): string | null {
  const transitions = asRecord(invoice.status_transitions);
  const paidAt = transitions?.paid_at;
  const created = invoice.created;
  const unix = typeof paidAt === "number" ? paidAt : typeof created === "number" ? created : null;
  if (unix === null) {
    return null;
  }
  return new Date(unix * 1000).toISOString().slice(0, 10);
}

function fromLineMetadata(invoice: Json): string | null {
  const lines = asRecord(invoice.lines)?.data;
  if (!Array.isArray(lines)) {
    return null;
  }
  for (const line of lines) {
    const personId = readMeta(asRecord(line)?.metadata);
    if (personId) {
      return personId;
    }
  }
  return null;
}

function subscriptionIdFromLines(invoice: Json): string | null {
  const lines = asRecord(invoice.lines)?.data;
  if (!Array.isArray(lines)) {
    return null;
  }
  for (const line of lines) {
    const id = asId(asRecord(line)?.subscription);
    if (id) {
      return id;
    }
  }
  return null;
}

export function centsToAmount(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.trunc(cents));
  const whole = Math.floor(abs / 100);
  const fraction = String(abs % 100).padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

function asPersonId(value: string | null): string | null {
  if (!value || !personIdPattern.test(value)) {
    return null;
  }
  return value;
}

function readMeta(value: unknown): string | null {
  return asText(asRecord(value)?.person_id);
}

function asId(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  return asText(asRecord(value)?.id);
}

function asText(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function asRecord(value: unknown): Json | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Json;
}
