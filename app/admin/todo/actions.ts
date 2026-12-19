"use server";

import { redirect } from "next/navigation";
import { isPersonId } from "@/lib/admin-membership";
import { clearPendingRemoval, setInCommunity, setInGroup } from "@/lib/admin-todo";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

// The ticks of R18. The dashboard (its to-do lists) and the member page both send them; the
// form says which one to go back to. Each database function checks the admin
// role again and writes the audit row.

export async function setInGroupAction(formData: FormData) {
  await requireAdminPage();
  const inGroup = text(formData, "inGroup") === "yes";
  const back = backPath(formData);
  try {
    await setInGroup(await createSupabaseServerClient(), {
      personId: text(formData, "personId"),
      listId: text(formData, "listId"),
      inGroup,
    });
  } catch (error) {
    fail(error, back);
  }
  redirect(`${back}saved=${inGroup ? "added" : "removed"}`);
}

export async function setInCommunityAction(formData: FormData) {
  await requireAdminPage();
  const inCommunity = text(formData, "inCommunity") === "yes";
  const back = backPath(formData);
  try {
    await setInCommunity(await createSupabaseServerClient(), {
      personId: text(formData, "personId"),
      inCommunity,
    });
  } catch (error) {
    fail(error, back);
  }
  redirect(`${back}saved=${inCommunity ? "added" : "removed"}`);
}

export async function clearPendingRemovalAction(formData: FormData) {
  await requireAdminPage();
  try {
    await clearPendingRemoval(await createSupabaseServerClient(), text(formData, "pendingId"));
  } catch (error) {
    fail(error, "/admin/dashboard?");
  }
  redirect("/admin/dashboard?saved=removed");
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

// Ends with ? or &, ready for one more parameter. Never a path from the form.
function backPath(formData: FormData): string {
  const personId = text(formData, "personId");
  if (text(formData, "from") === "member" && isPersonId(personId)) {
    return `/admin/members/${personId}?`;
  }
  return "/admin/dashboard?";
}

function fail(error: unknown, back: string): never {
  console.error("tick failed", error instanceof Error ? error.message : "error");
  redirect(`${back}error=tick`);
}
