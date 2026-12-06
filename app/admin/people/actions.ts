"use server";

import { redirect } from "next/navigation";
import {
  addMember,
  parseAmount,
  parseCurrency,
  parseUtcDate,
  recordPayment,
  setEndDate,
} from "@/lib/admin-membership";
import { normaliseEmail } from "@/lib/application";
import { requireAdminPage } from "@/lib/require-admin";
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
  const fullName = String(formData.get("fullName") ?? "");
  const email = normaliseEmail(String(formData.get("email") ?? "")) ?? "";
  const bestAlumnus = String(formData.get("bestAlumnus") ?? "");
  const connectionNote = String(formData.get("connectionNote") ?? "");
  const endsAt = parseUtcDate(String(formData.get("endsAt") ?? ""));
  const note = String(formData.get("note") ?? "");
  if (
    fullName.trim().length === 0 ||
    !email ||
    (bestAlumnus !== "yes" && bestAlumnus !== "no") ||
    !endsAt ||
    note.trim().length === 0
  ) {
    redirect("/admin/people?error=add");
  }
  try {
    await addMember(await createSupabaseServerClient(), {
      fullName,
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

function peoplePath(email: string): string {
  return `/admin/people?email=${encodeURIComponent(email)}`;
}
