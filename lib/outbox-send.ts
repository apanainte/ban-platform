// Real sending of the outbox emails (README, R22). The outbox stays the record
// of every email; this only delivers the rows still marked pending.

export type MailConfig = {
  host: string;
  port: number;
  user: string | null;
  password: string | null;
  from: string;
};

export type PendingEmail = {
  id: string;
  toAddress: string;
  subject: string;
  body: string;
  createdAt: Date;
};

export type Delivery = "sent" | "failed" | "skipped";

export type OutboxStore = {
  listPending(limit: number): Promise<PendingEmail[]>;
  // True only for the caller that moved the row from pending to sending,
  // so two servers never send one row twice.
  claim(id: string): Promise<boolean>;
  finish(id: string, delivery: Delivery, at: Date): Promise<void>;
};

export type Mailer = {
  send(email: { from: string; to: string; subject: string; text: string }): Promise<void>;
};

// A pending row older than this was written while sending was off. It is
// skipped, so turning sending on never mails a pile of old emails.
export const maxPendingAgeMs = 60 * 60 * 1000;

const batchSize = 20;

// Sending is off unless SEND_EMAILS is "true" and the SMTP settings are there.
export function readMailConfig(env: Record<string, string | undefined>): MailConfig | null {
  if (env.SEND_EMAILS !== "true") {
    return null;
  }
  const host = env.SMTP_HOST?.trim();
  const port = Number(env.SMTP_PORT);
  const from = env.EMAIL_FROM?.trim();
  if (!host || !from || !Number.isInteger(port) || port <= 0) {
    return null;
  }
  return {
    host,
    port,
    user: env.SMTP_USER?.trim() || null,
    password: env.SMTP_PASSWORD || null,
    from,
  };
}

// Synthetic people use reserved domains (RFC 2606, RFC 6761). Mail to them
// would only bounce, so it is never sent.
export function isUndeliverable(address: string): boolean {
  const domain = address.split("@").pop()?.toLowerCase() ?? "";
  return (
    /(^|\.)example\.(com|org|net)$/.test(domain) ||
    /(^|\.)(invalid|test|example|localhost)$/.test(domain)
  );
}

export async function deliverPending(
  store: OutboxStore,
  mailer: Mailer,
  from: string,
  now: () => Date = () => new Date(),
): Promise<Record<Delivery, number>> {
  const counts: Record<Delivery, number> = { sent: 0, failed: 0, skipped: 0 };
  const rows = await store.listPending(batchSize);

  for (const row of rows) {
    if (!(await store.claim(row.id))) {
      continue;
    }
    const at = now();
    let delivery: Delivery;
    if (isUndeliverable(row.toAddress) || at.getTime() - row.createdAt.getTime() > maxPendingAgeMs) {
      delivery = "skipped";
    } else {
      try {
        await mailer.send({ from, to: row.toAddress, subject: row.subject, text: row.body });
        delivery = "sent";
      } catch {
        delivery = "failed";
      }
    }
    await store.finish(row.id, delivery, at);
    counts[delivery] += 1;
  }

  return counts;
}
