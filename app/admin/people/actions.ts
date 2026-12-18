"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { sendPendingOutbox } from "@/lib/outbox-mailer";
import {
  addMember,
  parseAmount,
  parseCurrency,
  parseUtcDate,
  reactivateMember,
  recordPayment,
  setEndDate,
  suspendMember,
} from "@/lib/admin-membership";
import { normaliseEmail } from "@/lib/application";
import { requireAdminPage } from "@/lib/require-admin";
import { createStripe, subscriptionClient } from "@/lib/stripe";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function setEndDateAction(formData: FormData) {
  await requireAdminPage();
  const personId = String(formData.get("personId") ?? "");
  const email = String(formData.get("email") ?? "");
  const endsAt = parseUtcDate(String(formData.get("endsAt") ?? ""));
  const note = String(formData.get("note") ?? "");
  const back = peoplePath(email);
  if (!endsAt || note.trim().length === 0) {
    redirect(`${back}&error=end`);
  }
  try {
    await setEndDate(await createSupabaseServerClient(), { personId, endsAt, note });
  } catch (error) {
    console.error("set end date failed", error instanceof Error ? error.message : "error");
    redirect(`${back}&error=end`);
  }
  redirect(`${back}&saved=end`);
}

export async function recordPaymentAction(formData: FormData) {
  await requireAdminPage();
  after(sendPendingOutbox);
  const personId = String(formData.get("personId") ?? "");
  const email = String(formData.get("email") ?? "");
  const method = String(formData.get("method") ?? "");
  const amount = parseAmount(String(formData.get("amount") ?? ""));
  const currency = parseCurrency(String(formData.get("currency") ?? "EUR"));
  const paidOn = String(formData.get("paidOn") ?? "");
  const endsAt = parseUtcDate(String(formData.get("endsAt") ?? ""));
  const bankReference = String(formData.get("bankReference") ?? "");
  const note = String(formData.get("note") ?? "");
  const back = peoplePath(email);
  if (
    (method !== "bank_transfer" && method !== "manual") ||
    amount === null ||
    !currency ||
    !parseUtcDate(paidOn) ||
    !endsAt ||
    note.trim().length === 0
  ) {
    redirect(`${back}&error=payment`);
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
    redirect(`${back}&error=payment`);
  }
  redirect(`${back}&saved=payment`);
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
  if (
    firstName.trim().length === 0 ||
    surname.trim().length === 0 ||
    !email ||
    (bestAlumnus !== "yes" && bestAlumnus !== "no") ||
    !endsAt ||
    note.trim().length === 0
  ) {
    redirect("/admin/people?error=add");
  }
  try {
    await addMember(await createSupabaseServerClient(), {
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
    });
  } catch (error) {
    console.error("add member failed", error instanceof Error ? error.message : "error");
    redirect("/admin/people?error=add");
  }
  redirect(`/admin/people?email=${encodeURIComponent(email)}&saved=add`);
}

// R19. Stripe first, then the database. A refusal or a Stripe failure
// changes nothing.
export async function suspendAction(formData: FormData) {
  await requireAdminPage();
  const personId = String(formData.get("personId") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const back = peoplePath(String(formData.get("email") ?? ""));
  if (reason.trim().length === 0) {
    redirect(`${back}&error=reason`);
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
    redirect(`${back}&error=suspend_refused`);
  }
  if (result === "suspended") {
    redirect(`${back}&saved=suspend`);
  }
  redirect(
    `${back}&error=${
      result === "stripe_failed" ? "stripe" : result === "failed" ? "suspend_failed" : "suspend_refused"
    }`,
  );
}

export async function reactivateAction(formData: FormData) {
  await requireAdminPage();
  const personId = String(formData.get("personId") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const back = peoplePath(String(formData.get("email") ?? ""));
  if (reason.trim().length === 0) {
    redirect(`${back}&error=reason`);
  }
  try {
    await reactivateMember(await createSupabaseServerClient(), { personId, reason });
  } catch (error) {
    console.error("reactivate failed", error instanceof Error ? error.message : "error");
    redirect(`${back}&error=reactivate`);
  }
  redirect(`${back}&saved=reactivate`);
}

function peoplePath(email: string): string {
  return `/admin/people?email=${encodeURIComponent(email)}`;
}
