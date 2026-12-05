"use server";

import { redirect } from "next/navigation";
import { draftFromForm, validateApplication } from "@/lib/application";
import { submitApplication } from "@/lib/apply";
import type { ApplicationErrors } from "@/lib/application";
import { siteOrigin } from "@/lib/site";
import { createSecretClient } from "@/lib/supabase-secret";

export type ApplyState = {
  errors: ApplicationErrors;
};

export async function submitApplicationAction(
  _previous: ApplyState,
  formData: FormData,
): Promise<ApplyState> {
  const parsed = validateApplication(draftFromForm(formData));
  if (!parsed.ok) {
    return { errors: parsed.errors };
  }

  try {
    await submitApplication(createSecretClient(), parsed.value, await siteOrigin());
  } catch (error) {
    console.error("application submit failed", error instanceof Error ? error.name : "error");
    return { errors: { form: "Something went wrong. Please try again." } };
  }

  redirect("/apply/received");
}
