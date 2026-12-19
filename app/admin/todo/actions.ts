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
  const back = backTo(formData);
  try {
    await setInGroup(await createSupabaseServerClient(), {
      personId: text(formData, "personId"),
      listId: text(formData, "listId"),
      inGroup,
    });
  } catch (error) {
    fail(error, back);
  }
  redirect(back(`saved=${inGroup ? "added" : "removed"}`));
}

export async function setInCommunityAction(formData: FormData) {
  await requireAdminPage();
  const inCommunity = text(formData, "inCommunity") === "yes";
  const back = backTo(formData);
  try {
    await setInCommunity(await createSupabaseServerClient(), {
      personId: text(formData, "personId"),
      inCommunity,
    });
  } catch (error) {
    fail(error, back);
  }
  redirect(back(`saved=${inCommunity ? "added" : "removed"}`));
}

export async function clearPendingRemovalAction(formData: FormData) {
  await requireAdminPage();
  try {
    await clearPendingRemoval(await createSupabaseServerClient(), text(formData, "pendingId"));
  } catch (error) {
    fail(error, toDashboard);
  }
  redirect(toDashboard("saved=removed"));
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

// Where a tick goes back to, with one parameter. The dashboard opens at its
// to-do lists, where the message is. Never a path from the form.
type Back = (param: string) => string;

const toDashboard: Back = (param) => `/admin/dashboard?${param}#to-do`;

function backTo(formData: FormData): Back {
  const personId = text(formData, "personId");
  if (text(formData, "from") === "member" && isPersonId(personId)) {
    return (param) => `/admin/members/${personId}?${param}`;
  }
  return toDashboard;
}

function fail(error: unknown, back: Back): never {
  console.error("tick failed", error instanceof Error ? error.message : "error");
  redirect(back("error=tick"));
}
