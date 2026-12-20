import type { SupabaseClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { authUserAlreadyExists, authUserIsGone, internalAuthEmail } from "./auth-address";
import { normaliseEmail } from "./application";
import { signInLinkEmail, signInMessage } from "./messages";
import { mayReceiveSignInLink, type KnownPlace } from "./person-state";
import { describeSendError, isUndeliverable, readSignInMailConfig } from "./outbox-send";
import { requireSiteUrl } from "./site";

// One link a minute and five an hour, per email row. reserve_sign_in_send
// in the database uses the same two windows.
export const signInMinGapMs = 60 * 1000;
export const signInHourWindowMs = 60 * 60 * 1000;
export const signInHourMax = 5;

type PersonAuth = {
  id: string;
  emailId: string;
  address: string;
  firstName: string;
  membershipStatus: KnownPlace["membershipStatus"];
};

// A send exactly one minute or one hour ago no longer counts.
export function signInSendAllowed(sentAt: readonly Date[], now: Date): boolean {
  const minute = now.getTime() - signInMinGapMs;
  const hour = now.getTime() - signInHourWindowMs;
  let inMinute = 0;
  let inHour = 0;
  for (const at of sentAt) {
    const time = at.getTime();
    if (time > hour) {
      inHour += 1;
    }
    if (time > minute) {
      inMinute += 1;
    }
  }
  return inMinute < 1 && inHour < signInHourMax;
}

// R45: the link opens a page with a "Sign in" button. Only the button
// checks the token, so a mail scanner that opens the link uses up nothing.
export function confirmLink(siteUrl: string, tokenHash: string): string {
  const url = new URL("/sign-in/confirm", siteUrl);
  url.searchParams.set("token_hash", tokenHash);
  return url.toString();
}

// R45: at most 5 wrong codes per email row in 15 minutes. A try exactly
// 15 minutes ago no longer counts.
export const signInCodeWindowMs = 15 * 60 * 1000;
export const signInCodeMaxFailures = 5;
// Every code check answers after at least this long, so a known address,
// which waits for Supabase, is not slower than an unknown one (ADR-028).
export const signInCodeMinMs = 1500;

export function signInCodeTriesAllow(failedAt: readonly Date[], now: Date): boolean {
  const since = now.getTime() - signInCodeWindowMs;
  return failedAt.filter((at) => at.getTime() > since).length < signInCodeMaxFailures;
}

// Six digits; spaces a member types between them are ignored.
export function cleanSignInCode(raw: string): string | null {
  const code = raw.replace(/\s+/g, "");
  return /^\d{6}$/.test(code) ? code : null;
}

// Reserved domains bounce on a real mail server. The local catcher still
// accepts them, so 127.0.0.1 and localhost are the exception.
export function signInMailShouldSend(address: string, smtpHost: string | undefined): boolean {
  if (!isUndeliverable(address)) {
    return true;
  }
  const host = smtpHost?.trim().toLowerCase() ?? "";
  return host === "127.0.0.1" || host === "localhost";
}

// The message goes to the real address. The link itself never carries the
// internal Auth address.
export function signInMail(
  to: string,
  name: string,
  magicLink: string,
  code: string,
): { to: string; subject: string; text: string } {
  const message = signInLinkEmail(name, magicLink, code);
  return { to, subject: message.subject, text: message.body };
}

// The page always says the same thing, whether a link was sent or the
// attempt failed. The logged detail is an error name, never an address.
export async function signInFormAnswer(
  attempt: () => Promise<unknown>,
): Promise<{ message: string }> {
  try {
    await attempt();
  } catch (error) {
    console.error("sign-in link failed", error instanceof Error ? error.name : "error");
  }
  return { message: signInMessage };
}

// The page always says the same thing. This returns whether a link was
// actually handed to SMTP.
export async function requestSignInLink(
  secret: SupabaseClient,
  rawEmail: string,
  now = new Date(),
): Promise<{ sent: boolean }> {
  const email = normaliseEmail(rawEmail);
  if (!email) {
    return { sent: false };
  }

  const person = await findPerson(secret, email);
  if (!person || !mayReceiveSignInLink(person.membershipStatus)) {
    return { sent: false };
  }
  // example.com reaches Mailpit. A real mail host would only bounce it.
  if (!signInMailShouldSend(person.address, process.env.SMTP_HOST)) {
    return { sent: false };
  }

  if (!(await recentSendsAllow(secret, person.emailId, now))) {
    return { sent: false };
  }

  const reserved = await secret.rpc("reserve_sign_in_send", {
    p_email_id: person.emailId,
    p_at: now.toISOString(),
  });
  if (reserved.error) {
    throw reserved.error;
  }
  const sendId = typeof reserved.data === "string" ? reserved.data : null;
  if (!sendId) {
    return { sent: false };
  }

  try {
    const userId = await ensureAuthUser(secret, person.emailId);
    await linkAuthUser(secret, person.id, userId, person.emailId);
    const token = await magicToken(secret, person.emailId);
    const mail = signInMail(
      person.address,
      person.firstName,
      confirmLink(requireSiteUrl(), token.tokenHash),
      token.code,
    );
    await sendSignInMail(mail);
    return { sent: true };
  } catch (error) {
    await releaseSend(secret, sendId);
    if (error instanceof SignInMailError) {
      console.error("sign-in link not sent", error.detail);
      return { sent: false };
    }
    throw error;
  }
}

async function recentSendsAllow(
  secret: SupabaseClient,
  emailId: string,
  now: Date,
): Promise<boolean> {
  const since = new Date(now.getTime() - signInHourWindowMs).toISOString();
  const { data, error } = await secret
    .from("sign_in_link_sends")
    .select("sent_at")
    .eq("email_id", emailId)
    .gt("sent_at", since);
  if (error) {
    throw error;
  }
  const sentAt = (data ?? []).map((row) => new Date(row.sent_at));
  return signInSendAllowed(sentAt, now);
}

async function findPerson(secret: SupabaseClient, email: string): Promise<PersonAuth | null> {
  const { data: emailRow, error } = await secret
    .from("emails")
    .select("id, person_id, address")
    .eq("address", email)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!emailRow) {
    return null;
  }

  const [{ data: person, error: personError }, membershipResult] = await Promise.all([
    secret.from("people").select("first_name").eq("id", emailRow.person_id).single(),
    secret
      .from("memberships")
      .select("status")
      .eq("person_id", emailRow.person_id)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (personError) {
    throw personError;
  }
  if (membershipResult.error) {
    throw membershipResult.error;
  }

  const status = membershipResult.data?.status;
  return {
    id: emailRow.person_id,
    emailId: emailRow.id,
    address: emailRow.address,
    firstName: person.first_name,
    membershipStatus:
      status === "member" || status === "suspended" || status === "cancelled" ? status : null,
  };
}

async function ensureAuthUser(secret: SupabaseClient, emailId: string): Promise<string> {
  const internal = internalAuthEmail(emailId);
  const existing = await secret
    .from("person_auth_users")
    .select("user_id")
    .eq("email_id", emailId)
    .maybeSingle();
  if (existing.error) {
    throw existing.error;
  }
  if (existing.data?.user_id) {
    const user = await secret.auth.admin.getUserById(existing.data.user_id);
    if (user.data.user?.id) {
      return user.data.user.id;
    }
    if (user.error && !authUserIsGone(user.error)) {
      throw user.error;
    }
    const removed = await secret.from("person_auth_users").delete().eq("user_id", existing.data.user_id);
    if (removed.error) {
      throw removed.error;
    }
  }

  const created = await secret.auth.admin.createUser({
    email: internal,
    email_confirm: true,
  });
  if (!created.error && created.data.user?.id) {
    return created.data.user.id;
  }
  if (created.error && authUserAlreadyExists(created.error.message)) {
    const again = await secret.auth.admin.generateLink({
      type: "magiclink",
      email: internal,
    });
    if (again.data.user?.id) {
      return again.data.user.id;
    }
    throw again.error ?? new Error("auth user missing");
  }
  throw created.error ?? new Error("auth user missing");
}

// The link and the code come from the same call and are the same one-time
// token (ADR-028).
async function magicToken(
  secret: SupabaseClient,
  emailId: string,
): Promise<{ tokenHash: string; code: string }> {
  const generated = await secret.auth.admin.generateLink({
    type: "magiclink",
    email: internalAuthEmail(emailId),
  });
  const tokenHash = generated.data?.properties?.hashed_token;
  const code = generated.data?.properties?.email_otp;
  if (generated.error || !tokenHash || !code) {
    throw generated.error ?? new Error("auth user missing");
  }
  return { tokenHash, code };
}

// R45: checks a code typed on the sign-in page. `auth` is the client that
// writes the session cookies. Returns true only when the person is signed
// in; every other case is the same false, whatever the address.
export async function verifySignInCode(
  secret: SupabaseClient,
  auth: SupabaseClient,
  rawEmail: string,
  rawCode: string,
  now = new Date(),
): Promise<boolean> {
  const email = normaliseEmail(rawEmail);
  if (!email) {
    return false;
  }
  const person = await findPerson(secret, email);
  if (!person || !mayReceiveSignInLink(person.membershipStatus)) {
    return false;
  }

  const since = new Date(now.getTime() - signInCodeWindowMs).toISOString();
  const failures = await secret
    .from("sign_in_code_failures")
    .select("tried_at")
    .eq("email_id", person.emailId)
    .gt("tried_at", since);
  if (failures.error) {
    throw failures.error;
  }
  // After 5 wrong codes the code is not checked at all, so even the right
  // one no longer works; the member asks for a new email.
  if (!signInCodeTriesAllow((failures.data ?? []).map((row) => new Date(row.tried_at)), now)) {
    return false;
  }

  const code = cleanSignInCode(rawCode);
  const verified = code
    ? await auth.auth.verifyOtp({ email: internalAuthEmail(person.emailId), token: code, type: "magiclink" })
    : null;
  if (verified && !verified.error) {
    return true;
  }
  const recorded = await secret
    .from("sign_in_code_failures")
    .insert({ email_id: person.emailId, tried_at: now.toISOString() });
  if (recorded.error) {
    throw recorded.error;
  }
  return false;
}

async function linkAuthUser(
  secret: SupabaseClient,
  personId: string,
  userId: string,
  emailId: string,
): Promise<void> {
  const { error } = await secret.rpc("link_auth_user", {
    p_person_id: personId,
    p_user_id: userId,
    p_email_id: emailId,
  });
  if (error) {
    throw error;
  }
}

async function releaseSend(secret: SupabaseClient, sendId: string): Promise<void> {
  const { error } = await secret.from("sign_in_link_sends").delete().eq("id", sendId);
  if (error) {
    console.error("sign-in link limit release failed", error.name ?? "error");
  }
}

// Sign-in links and add-email links (R33) go straight to SMTP, not through
// the outbox (ADR-011, ADR-018).
export class SignInMailError extends Error {
  detail: string;

  constructor(detail: string) {
    super("sign-in link not sent");
    this.name = "SignInMailError";
    this.detail = detail;
  }
}

export async function sendSignInMail(mail: { to: string; subject: string; text: string }): Promise<void> {
  const config = readSignInMailConfig(process.env);
  if (!config) {
    throw new SignInMailError("not configured");
  }
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: config.user ? { user: config.user, pass: config.password ?? "" } : undefined,
  });
  try {
    await transport.sendMail({
      from: config.from,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
    });
  } catch (error) {
    throw new SignInMailError(describeSendError(error));
  }
}
