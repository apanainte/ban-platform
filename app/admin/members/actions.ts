"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { sendPendingOutbox } from "@/lib/outbox-mailer";
import {
  addMember,
  isManualPaymentMethod,
  isPersonId,
  parseAmount,
  parseCurrency,
  parseUtcDate,
  reactivateMember,
  recordPayment,
  setEndDate,
  setName,
  suspendMember,
} from "@/lib/admin-membership";
import { normaliseEmail } from "@/lib/application";
import { requireAdminPage } from "@/lib/require-admin";
import { createStripe, subscriptionClient } from "@/lib/stripe";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function setEndDateAction(formData: FormData) {
  await requireAdminPage();
  const personId = personIdFrom(formData);
  const endsAt = parseUtcDate(String(formData.get("endsAt") ?? ""));
  const note = String(formData.get("note") ?? "");
  const back = `${memberPath(personId)}/payments?`;
  if (!endsAt || note.trim().length === 0) {
    redirect(`${back}error=end`);
  }
  try {
    await setEndDate(await createSupabaseServerClient(), { personId, endsAt, note });
  } catch (error) {
    console.error("set end date failed", error instanceof Error ? error.message : "error");
    redirect(`${back}error=end`);
  }
  redirect(`${back}saved=end`);
}

export async function recordPaymentAction(formData: FormData) {
  await requireAdminPage();
  after(sendPendingOutbox);
  const personId = personIdFrom(formData);
  const method = String(formData.get("method") ?? "");
  // A waived year is always a payment of zero (R44): an empty amount means
  // 0, and any other amount is refused rather than quietly dropped.
  const typedAmount = String(formData.get("amount") ?? "");
  const amount =
    method === "waived"
      ? typedAmount.trim() === "" || parseAmount(typedAmount) === 0
        ? 0
        : null
      : parseAmount(typedAmount);
  const currency = parseCurrency(String(formData.get("currency") ?? "EUR"));
  const paidOn = String(formData.get("paidOn") ?? "");
  const endsAt = parseUtcDate(String(formData.get("endsAt") ?? ""));
  const bankReference = String(formData.get("bankReference") ?? "");
  const note = String(formData.get("note") ?? "");
  const back = `${memberPath(personId)}/payments?`;
  if (
    !isManualPaymentMethod(method) ||
    amount === null ||
    !currency ||
    !parseUtcDate(paidOn) ||
    !endsAt ||
    note.trim().length === 0
  ) {
    redirect(`${back}error=payment`);
  }
  try {
    await recordPayment(await createSupabaseServerClient(), {
      personId,
      method,
      amount,
      currency,
      paidOn,
      bankReference,
      endsAt,
      note,
    });
  } catch (error) {
    console.error("record payment failed", error instanceof Error ? error.message : "error");
    redirect(`${back}error=payment`);
  }
  redirect(`${back}saved=payment`);
}

export async function addMemberAction(formData: FormData) {
  await requireAdminPage();
  after(sendPendingOutbox);
  const firstName = String(formData.get("firstName") ?? "");
  const surname = String(formData.get("surname") ?? "");
  const email = normaliseEmail(String(formData.get("email") ?? "")) ?? "";
  const bestAlumnus = String(formData.get("bestAlumnus") ?? "");
  const connectionNote = String(formData.get("connectionNote") ?? "");
  const endsAt = parseUtcDate(String(formData.get("endsAt") ?? ""));
  const note = String(formData.get("note") ?? "");
  const consent = formData.get("consent") === "yes";
  if (
    !consent ||
    firstName.trim().length === 0 ||
    surname.trim().length === 0 ||
    !email ||
    (bestAlumnus !== "yes" && bestAlumnus !== "no") ||
    !endsAt ||
    note.trim().length === 0
  ) {
    redirect("/admin/members/new?error=add");
  }
  let personId: string;
  try {
    personId = await addMember(await createSupabaseServerClient(), {
      firstName,
      surname,
      place: {
        city: String(formData.get("city") ?? ""),
        country: String(formData.get("country") ?? ""),
        birthDay: String(formData.get("birthDay") ?? ""),
        birthMonth: String(formData.get("birthMonth") ?? ""),
      },
      email,
      bestAlumnus: bestAlumnus === "yes",
      connectionNote,
      endsAt,
      note,
      consent,
    });
  } catch (error) {
    console.error("add member failed", error instanceof Error ? error.message : "error");
    redirect("/admin/members/new?error=add");
  }
  redirect(`${memberPath(personId)}?saved=add`);
}

// R19. Stripe first, then the database. A refusal or a Stripe failure
// changes nothing.
export async function suspendAction(formData: FormData) {
  await requireAdminPage();
  const personId = personIdFrom(formData);
  const reason = String(formData.get("reason") ?? "");
  const back = `${memberPath(personId)}?`;
  if (reason.trim().length === 0) {
    redirect(`${back}error=reason`);
  }
  let result: Awaited<ReturnType<typeof suspendMember>>;
  try {
    result = await suspendMember(await createSupabaseServerClient(), {
      personId,
      reason,
      stripe: () => subscriptionClient(createStripe()),
    });
  } catch (error) {
    console.error("suspend failed", error instanceof Error ? error.message : "error");
    redirect(`${back}error=suspend_refused`);
  }
  if (result === "suspended") {
    redirect(`${back}saved=suspend`);
  }
  redirect(
    `${back}error=${
      result === "stripe_failed" ? "stripe" : result === "failed" ? "suspend_failed" : "suspend_refused"
    }`,
  );
}

export async function reactivateAction(formData: FormData) {
  await requireAdminPage();
  const personId = personIdFrom(formData);
  const reason = String(formData.get("reason") ?? "");
  const back = `${memberPath(personId)}?`;
  if (reason.trim().length === 0) {
    redirect(`${back}error=reason`);
  }
  try {
    await reactivateMember(await createSupabaseServerClient(), { personId, reason });
  } catch (error) {
    console.error("reactivate failed", error instanceof Error ? error.message : "error");
    redirect(`${back}error=reactivate`);
  }
  redirect(`${back}saved=reactivate`);
}

// R26: an admin corrects a name.
export async function setNameAction(formData: FormData) {
  await requireAdminPage();
  const personId = personIdFrom(formData);
  const back = `${memberPath(personId)}?`;
  try {
    await setName(await createSupabaseServerClient(), {
      personId,
      firstName: String(formData.get("firstName") ?? ""),
      surname: String(formData.get("surname") ?? ""),
    });
  } catch (error) {
    console.error("set name failed", error instanceof Error ? error.message : "error");
    redirect(`${back}error=name`);
  }
  redirect(`${back}saved=name`);
}

// A person is found by ID, never by email (ADR-017). A value that is not an
// ID goes back to the list, so it never becomes part of a path.
function personIdFrom(formData: FormData): string {
  const personId = String(formData.get("personId") ?? "");
  if (!isPersonId(personId)) {
    redirect("/admin/members");
  }
  return personId;
}

function memberPath(personId: string): string {
  return `/admin/members/${personId}`;
}
