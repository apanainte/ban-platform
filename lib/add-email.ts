import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normaliseEmail } from "./application";
import { addEmailEmail } from "./messages";

// R33, ADR-018. The member asks to add an address; it waits in
// email_confirmations and can sign in only once the link sent to it is
// opened. Only the hash of the token is stored.

export type AddEmailRequest = "sent" | "invalid" | "too_many";
export type AddEmailConfirm = "added" | "invalid";

type Mail = { to: string; subject: string; text: string };

export function newEmailToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashEmailToken(token) };
}

export function hashEmailToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function addEmailLink(siteUrl: string, token: string): string {
  const url = new URL("/add-email", siteUrl);
  url.searchParams.set("token", token);
  return url.toString();
}

// Called with the secret key, for the person of a session the caller has
// already checked. The database function is not open to the browser, so
// the token is always made here and only reaches the address by email.
// "sent" also covers an address that someone already has: no row, no
// email, the same answer on the page.
export async function requestAddEmail(input: {
  secret: SupabaseClient;
  personId: string;
  rawAddress: string;
  firstName: string;
  siteUrl: string;
  shouldSend: (address: string) => boolean;
  send: (mail: Mail) => Promise<void>;
}): Promise<AddEmailRequest> {
  const address = normaliseEmail(input.rawAddress);
  if (!address) {
    return "invalid";
  }
  const { token, hash } = newEmailToken();
  const { data, error } = await input.secret.rpc("member_request_email", {
    p_person_id: input.personId,
    p_address: address,
    p_token_hash: hash,
  });
  if (error) {
    throw error;
  }
  if (data === "too_many") {
    return "too_many";
  }
  if (data === "created" && input.shouldSend(address)) {
    const message = addEmailEmail(input.firstName, addEmailLink(input.siteUrl, token));
    await input.send({ to: address, subject: message.subject, text: message.body });
  }
  return "sent";
}

// Called with the secret key when the member presses the button on the
// page the link opens.
export async function confirmAddEmail(
  secret: SupabaseClient,
  token: string,
): Promise<AddEmailConfirm> {
  if (!token) {
    return "invalid";
  }
  const { data, error } = await secret.rpc("confirm_email", {
    p_token_hash: hashEmailToken(token),
  });
  if (error) {
    throw error;
  }
  return data === "added" ? "added" : "invalid";
}
