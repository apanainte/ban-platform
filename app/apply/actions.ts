"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { sendPendingOutbox } from "@/lib/outbox-mailer";
import { draftFromForm, validateApplication } from "@/lib/application";
import { submitApplication } from "@/lib/apply";
import { applyTooManyError, clientAddress, reserveApplyTry } from "@/lib/apply-limits";
import { spamTrapFilled } from "@/lib/spam-trap";
import type { ApplicationErrors } from "@/lib/application";
import { createSecretClient } from "@/lib/supabase-secret";

export type ApplyState = {
  errors: ApplicationErrors;
};

export async function submitApplicationAction(
  _previous: ApplyState,
  formData: FormData,
): Promise<ApplyState> {
  // R47: a filled-in spam trap gets the normal page; nothing is saved.
  if (spamTrapFilled(formData)) {
    // No form data in the log; it only shows if real people trip the trap.
    console.warn("apply spam trap filled");
    redirect("/apply/received");
  }
  after(sendPendingOutbox);
  const parsed = validateApplication(draftFromForm(formData));
  if (!parsed.ok) {
    return { errors: parsed.errors };
  }

  try {
    const secret = createSecretClient();
    const address = clientAddress(await headers(), process.env.VERCEL === "1");
    if (!(await reserveApplyTry(secret, address))) {
      return { errors: { form: applyTooManyError } };
    }
    await submitApplication(secret, parsed.value);
  } catch (error) {
    console.error("application submit failed", error instanceof Error ? error.name : "error");
    return { errors: { form: "Something went wrong. Please try again." } };
  }

  redirect("/apply/received");
}
