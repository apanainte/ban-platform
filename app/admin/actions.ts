"use server";

import { redirect } from "next/navigation";
import { decideApplication } from "@/lib/review";
import { requireAdminPage } from "@/lib/require-admin";
import { siteOrigin } from "@/lib/site";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function acceptApplicationAction(formData: FormData) {
  await requireAdminPage();
  const applicationId = String(formData.get("applicationId") ?? "");
  try {
    await decideApplication(
      await createSupabaseServerClient(),
      applicationId,
      "accepted",
      null,
      await siteOrigin(),
    );
  } catch (error) {
    console.error("accept failed", error instanceof Error ? error.name : "error");
    redirect("/admin?error=1");
  }
  redirect("/admin");
}

export async function rejectApplicationAction(formData: FormData) {
  await requireAdminPage();
  const applicationId = String(formData.get("applicationId") ?? "");
  const reason = String(formData.get("reason") ?? "");
  if (reason.trim().length === 0) {
    redirect("/admin?error=reason");
  }
  try {
    await decideApplication(
      await createSupabaseServerClient(),
      applicationId,
      "rejected",
      reason.trim(),
      await siteOrigin(),
    );
  } catch (error) {
    console.error("reject failed", error instanceof Error ? error.name : "error");
    redirect("/admin?error=1");
  }
  redirect("/admin");
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}
