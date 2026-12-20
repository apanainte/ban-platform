import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanName, isBanEmail, nameError, normaliseEmail, personalEmailError } from "./application";
import { validateLocationBirthday, type LocationBirthdayDraft } from "./location-birthday";
import { loadStripeCustomerIds } from "./member-area";
import {
  addMemberConsentStatement,
  addMemberConsentVersion,
  renewedEmail,
  welcomeEmail,
} from "./messages";
import { personState, type KnownPlace, type PersonView } from "./person-state";
import { cancelRenewalsThen, type SubscriptionClient } from "./stripe";

export type AdminPerson = PersonView & {
  id: string;
  firstName: string;
  fullName: string;
  emails: string[];
  // The status and the note of the latest membership. The note of a
  // suspended membership is the reason it was suspended.
  membershipStatus: KnownPlace["membershipStatus"];
  membershipNote: string | null;
  isAdmin: boolean;
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseAmount(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount < 0) {
    return null;
  }
  return amount;
}

export function parseCurrency(value: string): string | null {
  const currency = value.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    return null;
  }
  return currency;
}

export function parseUtcDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return null;
  }
  return date;
}

export async function loadPerson(
  supabase: SupabaseClient,
  personId: string,
  now = new Date(),
): Promise<AdminPerson | null> {
  if (!isPersonId(personId)) {
    return null;
  }
  const { data: person, error } = await supabase
    .from("people")
    .select("id, first_name, full_name, emails(address), roles(role)")
    .eq("id", personId)
    .maybeSingle();

  if (error) {
    throw error;
  }
  if (!person) {
    return null;
  }

  const [{ data: membership, error: membershipError }, { data: application, error: applicationError }] =
    await Promise.all([
      supabase
        .from("memberships")
        .select("id, status, ends_at, note")
        .eq("person_id", personId)
        .order("started_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from("applications").select("status").eq("person_id", personId).maybeSingle(),
    ]);

  if (membershipError) {
    throw membershipError;
  }
  if (applicationError) {
    throw applicationError;
  }

  const place: KnownPlace = {
    applicationStatus:
      application?.status === "applied" ||
      application?.status === "accepted" ||
      application?.status === "rejected"
        ? application.status
        : null,
    membershipStatus:
      membership?.status === "member" ||
      membership?.status === "suspended" ||
      membership?.status === "cancelled"
        ? membership.status
        : null,
    membershipEnd: membership?.ends_at ? new Date(membership.ends_at) : null,
  };
  const view = personState(place, now);
  const emailRows = person.emails as { address: string }[] | { address: string } | null;
  const emails = Array.isArray(emailRows)
    ? emailRows.map((row) => row.address)
    : emailRows
      ? [emailRows.address]
      : [];

  const roleRows = person.roles as { role: string }[] | { role: string } | null;
  const roles = Array.isArray(roleRows) ? roleRows : roleRows ? [roleRows] : [];

  return {
    id: person.id,
    firstName: person.first_name,
    fullName: person.full_name,
    emails,
    state: view.state,
    endsAt: view.endsAt,
    membershipStatus: place.membershipStatus,
    membershipNote: membership?.note ?? null,
    isAdmin: roles.some((row) => row.role === "admin"),
  };
}

export type SuspendResult = "suspended" | "refused" | "stripe_failed" | "failed";

// R19. Suspending cancels the Stripe renewal first (decision of 2026-12-07),
// in the order account deletion uses. Whether the person can be suspended
// is checked before Stripe is called: admin_suspend refuses the same cases,
// and by then the renewal would already be gone. "failed" means the
// database refused after Stripe had cancelled.
export async function suspendMember(
  supabase: SupabaseClient,
  input: { personId: string; reason: string; stripe: () => SubscriptionClient },
): Promise<SuspendResult> {
  await assertAdmin(supabase);
  requireNote(input.reason);
  requirePersonId(input.personId);
  const person = await loadPerson(supabase, input.personId);
  if (!person || person.membershipStatus !== "member" || person.isAdmin) {
    return "refused";
  }
  const result = await cancelRenewalsThen({
    what: "suspend",
    customerIds: await loadStripeCustomerIds(supabase, input.personId),
    stripe: input.stripe,
    write: () =>
      supabase.rpc("admin_suspend", {
        p_person_id: input.personId,
        p_reason: input.reason.trim(),
      }),
  });
  if (result === "done") {
    return "suspended";
  }
  return result === "stripe_failed" ? "stripe_failed" : "failed";
}

// The same end date comes back. No Stripe subscription is made.
export async function reactivateMember(
  supabase: SupabaseClient,
  input: { personId: string; reason: string },
): Promise<void> {
  await assertAdmin(supabase);
  requireNote(input.reason);
  requirePersonId(input.personId);
  const { error } = await supabase.rpc("admin_reactivate", {
    p_person_id: input.personId,
    p_reason: input.reason.trim(),
  });
  if (error) {
    throw error;
  }
}

export async function setEndDate(
  supabase: SupabaseClient,
  input: { personId: string; endsAt: Date; note: string },
): Promise<void> {
  await assertAdmin(supabase);
  requireNote(input.note);
  requirePersonId(input.personId);
  const { error } = await supabase.rpc("admin_set_end_date", {
    p_person_id: input.personId,
    p_ends_at: input.endsAt.toISOString(),
    p_note: input.note.trim(),
  });
  if (error) {
    throw error;
  }
}

// R6 and R44: the ways an admin can record a payment by hand. "manual"
// stays for any other case.
export const manualPaymentMethods = ["bank_transfer", "cash", "waived", "manual"] as const;
export type ManualPaymentMethod = (typeof manualPaymentMethods)[number];

export function isManualPaymentMethod(value: string): value is ManualPaymentMethod {
  return (manualPaymentMethods as readonly string[]).includes(value);
}

// Only a bank transfer has a bank reference; cash and waived take none (R44).
export function takesBankReference(method: ManualPaymentMethod): boolean {
  return method === "bank_transfer" || method === "manual";
}

export async function recordPayment(
  supabase: SupabaseClient,
  input: {
    personId: string;
    method: ManualPaymentMethod;
    amount: number;
    currency: string;
    paidOn: string;
    bankReference: string;
    endsAt: Date;
    note: string;
  },
): Promise<void> {
  await assertAdmin(supabase);
  requireNote(input.note);
  requirePersonId(input.personId);
  if (!isManualPaymentMethod(input.method)) {
    throw new Error("invalid method");
  }
  if (input.method === "bank_transfer" && input.bankReference.trim().length === 0) {
    throw new Error("bank reference required");
  }
  if (input.method === "waived" && input.amount !== 0) {
    throw new Error("waived amount must be 0");
  }
  const person = await loadPerson(supabase, input.personId);
  if (!person) {
    throw new Error("person not found");
  }
  const welcome = welcomeEmail(person.firstName, input.endsAt);
  const renewed = renewedEmail(person.firstName, input.endsAt);
  const { error } = await supabase.rpc("admin_record_payment", {
    p_person_id: input.personId,
    p_method: input.method,
    p_amount: input.amount,
    p_currency: input.currency,
    p_paid_on: input.paidOn,
    p_bank_reference: takesBankReference(input.method) ? input.bankReference.trim() : "",
    p_ends_at: input.endsAt.toISOString(),
    p_note: input.note.trim(),
    p_welcome_subject: welcome.subject,
    p_welcome_body: welcome.body,
    p_renewed_subject: renewed.subject,
    p_renewed_body: renewed.body,
  });
  if (error) {
    throw error;
  }
}

// R26: an admin corrects a first name or a surname on the member page.
export async function setName(
  supabase: SupabaseClient,
  input: { personId: string; firstName: string; surname: string },
): Promise<void> {
  requirePersonId(input.personId);
  const firstName = cleanName(input.firstName);
  const surname = cleanName(input.surname);
  if (nameError(firstName, "first name") || nameError(surname, "surname")) {
    throw new Error("invalid name");
  }
  const { error } = await supabase.rpc("admin_set_name", {
    p_person_id: input.personId,
    p_first_name: firstName,
    p_surname: surname,
  });
  if (error) {
    throw error;
  }
}

export async function addMember(
  supabase: SupabaseClient,
  input: {
    firstName: string;
    surname: string;
    place: LocationBirthdayDraft;
    email: string;
    bestAlumnus: boolean;
    connectionNote: string;
    endsAt: Date;
    note: string;
    consent: boolean;
  },
): Promise<string> {
  await assertAdmin(supabase);
  requireNote(input.note);
  if (!input.consent) {
    throw new Error("consent required");
  }
  const email = normaliseEmail(input.email);
  if (!email) {
    throw new Error("invalid email");
  }
  if (isBanEmail(email)) {
    throw new Error(personalEmailError);
  }
  const firstName = cleanName(input.firstName);
  const surname = cleanName(input.surname);
  if (nameError(firstName, "first name") || nameError(surname, "surname")) {
    throw new Error("invalid name");
  }
  const place = validateLocationBirthday(input.place);
  if (!place.ok) {
    throw new Error("invalid location or birthday");
  }
  if (!input.bestAlumnus && input.connectionNote.trim().length === 0) {
    throw new Error("connection note required");
  }
  const welcome = welcomeEmail(firstName, input.endsAt);
  const { data, error } = await supabase.rpc("admin_add_member", {
    p_first_name: firstName,
    p_surname: surname,
    p_city: place.value.city,
    p_country: place.value.country,
    p_birth_day: place.value.birthDay,
    p_birth_month: place.value.birthMonth,
    p_email: email,
    p_best_alumnus: input.bestAlumnus,
    p_connection_note: input.bestAlumnus ? null : input.connectionNote.trim(),
    p_ends_at: input.endsAt.toISOString(),
    p_note: input.note.trim(),
    p_welcome_subject: welcome.subject,
    p_welcome_body: welcome.body,
    p_consent_statement: addMemberConsentStatement,
    p_consent_version: addMemberConsentVersion,
  });
  if (error) {
    throw error;
  }
  if (typeof data !== "string") {
    throw new Error("person not found");
  }
  return data;
}

async function assertAdmin(supabase: SupabaseClient): Promise<void> {
  const { data, error } = await supabase.rpc("is_admin");
  if (error) {
    throw error;
  }
  if (data !== true) {
    throw new Error("not admin");
  }
}

function requireNote(note: string): void {
  if (note.trim().length === 0) {
    throw new Error("note required");
  }
}

export function isUuid(value: string): boolean {
  return uuidPattern.test(value);
}

// Admin pages find a person by ID, never by email (ADR-017).
export function isPersonId(value: string): boolean {
  return isUuid(value);
}

function requirePersonId(personId: string): void {
  if (!isPersonId(personId)) {
    throw new Error("person not found");
  }
}
