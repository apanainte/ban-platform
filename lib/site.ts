// Email links are built only from this variable. The request host is not
// used: a forged Host header must not land in an email to a real person.

export function requireSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (!configured) {
    throw new Error("Missing NEXT_PUBLIC_SITE_URL");
  }
  return configured;
}
