import { headers } from "next/headers";

export async function siteOrigin(): Promise<string | null> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (configured) {
    return configured;
  }

  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  if (!host) {
    return null;
  }

  const proto = headerList.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}
