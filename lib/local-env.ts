// Builds .env.local for the local stack from `supabase status -o json`, so
// a session that may not read .env.local (ADR-030) can still run test:db.
// Only local values: no Stripe key, and emails are not sent.

export type SupabaseStatus = Record<string, string | undefined>;

export function localEnvFile(status: SupabaseStatus): string {
  const url = status.API_URL;
  const publishable = status.PUBLISHABLE_KEY;
  const secret = status.SECRET_KEY;
  if (!url || !publishable || !secret) {
    throw new Error("supabase status has no API_URL, PUBLISHABLE_KEY or SECRET_KEY: is the local stack running?");
  }
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
    throw new Error("supabase status does not point at the local stack.");
  }
  return [
    "# Written by npm run env:local for the local stack only.",
    `NEXT_PUBLIC_SUPABASE_URL=${url}`,
    `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${publishable}`,
    `SUPABASE_SECRET_KEY=${secret}`,
    "NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000",
    "STRIPE_SECRET_KEY=",
    "STRIPE_WEBHOOK_SECRET=",
    "WHATSAPP_INVITE_URL=",
    "SEND_EMAILS=",
    "SMTP_HOST=127.0.0.1",
    "SMTP_PORT=54325",
    "SMTP_USER=",
    "SMTP_PASSWORD=",
    "EMAIL_FROM=",
    "",
  ].join("\n");
}
