"use server";

import { redirect } from "next/navigation";
import { confirmAddEmail, type AddEmailConfirm } from "@/lib/add-email";
import { createSecretClient } from "@/lib/supabase-secret";

// R33. The link opens a page with a button, so a mail scanner that only
// opens the link does not use it up.
export async function confirmAddEmailAction(formData: FormData) {
  const token = formData.get("token");
  let result: AddEmailConfirm = "invalid";
  try {
    result = await confirmAddEmail(createSecretClient(), typeof token === "string" ? token : "");
  } catch (error) {
    console.error("add email confirm failed", error instanceof Error ? error.name : "error");
  }
  redirect(`/add-email?result=${result}`);
}
