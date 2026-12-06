"use server";

import { redirect } from "next/navigation";
import type Stripe from "stripe";
import { requireStates } from "@/lib/guard";
import {
  loadMemberEmails,
  loadStripeCustomer,
  loadStripeCustomerIds,
  whatsappInviteUrl,
} from "@/lib/member-area";
import { emailRemoval, validateProfile } from "@/lib/member-profile";
import { deleteAccount, type SubscriptionClient } from "@/lib/my-data";
import { openCustomerPortal, type PortalClient, type PortalResult } from "@/lib/portal";
import { requireSiteUrl } from "@/lib/site";
import { createStripe } from "@/lib/stripe";
import { createSupabaseServerClient } from "@/lib/supabase-server";

// Every action checks the session on the server first. The writes go
// through the member_ database functions, which find the person from the
// session again and take no person id from the form.

const profilePath = "/members/profile";
const listsPath = "/members/lists";
const whatsappPath = "/members/whatsapp";
const myDataPath = "/members/my-data";

export async function updateProfileAction(formData: FormData) {
  const session = await requireStates(["active"]);
  const supabase = await createSupabaseServerClient();
  const { data: person, error } = await supabase
    .from("people")
    .select("best_alumnus")
    .eq("id", session.personId)
    .single();
  if (error) {
    fail("profile", error.message, `${profilePath}?error=save`);
  }
  const parsed = validateProfile(
    {
      fullName: text(formData, "fullName"),
      whatsapp: text(formData, "whatsapp"),
      localGroupIds: formData.getAll("localGroupIds").map(String),
    },
    person.best_alumnus === true,
  );
  if (!parsed.ok) {
    redirect(`${profilePath}?error=${parsed.problem}`);
  }
  const { error: saveError } = await supabase.rpc("member_update_profile", {
    p_full_name: parsed.value.fullName,
    p_whatsapp: parsed.value.whatsapp,
    p_local_group_ids: parsed.value.localGroupIds,
  });
  if (saveError) {
    fail("profile", saveError.message, `${profilePath}?error=save`);
  }
  redirect(`${profilePath}?saved=profile`);
}

export async function setPrimaryEmailAction(formData: FormData) {
  await requireStates(["active"]);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("member_set_primary_email", {
    p_email_id: text(formData, "emailId"),
  });
  if (error) {
    fail("primary email", error.message, `${profilePath}?error=email`);
  }
  redirect(`${profilePath}?saved=primary`);
}

export async function removeEmailAction(formData: FormData) {
  const session = await requireStates(["active"]);
  const supabase = await createSupabaseServerClient();
  const emailId = text(formData, "emailId");
  const check = emailRemoval(
    await loadMemberEmails(supabase, session.personId),
    emailId,
    session.email,
  );
  if (check !== "ok") {
    redirect(`${profilePath}?error=${check === "not_found" ? "email" : check}`);
  }
  const { error } = await supabase.rpc("member_remove_email", { p_email_id: emailId });
  if (error) {
    fail("remove email", error.message, `${profilePath}?error=email`);
  }
  redirect(`${profilePath}?saved=removed`);
}

export async function openPortalAction() {
  const session = await requireStates(["active"]);
  const supabase = await createSupabaseServerClient();
  let result: PortalResult;
  try {
    result = await openCustomerPortal({
      stripe: asPortalClient(createStripe()),
      customerId: await loadStripeCustomer(supabase, session.personId),
      siteUrl: requireSiteUrl(),
    });
  } catch (error) {
    fail("portal", error instanceof Error ? error.message : "error", `${profilePath}?error=portal`);
  }
  if (!result.ok) {
    fail("portal", result.reason, `${profilePath}?error=portal`);
  }
  redirect(result.url);
}

export async function setListAction(formData: FormData) {
  await requireStates(["active"]);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("member_set_list", {
    p_mailing_list_id: text(formData, "listId"),
    p_wants: text(formData, "wants") === "on",
  });
  if (error) {
    fail("list", error.message, `${listsPath}?error=save`);
  }
  redirect(`${listsPath}?saved=list`);
}

// The same button is on the lists page and on My data; it returns to the
// page it was clicked on.
export async function turnOffListsAction(formData: FormData) {
  await requireStates(["active"]);
  const back = text(formData, "from") === "my-data" ? myDataPath : listsPath;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("member_turn_off_lists");
  if (error) {
    fail("lists off", error.message, `${back}?error=save`);
  }
  redirect(`${back}?saved=all_off`);
}

// R13. Stripe first, then the database, then sign out. An admin keeps
// their account (decision D); the database function refuses it too.
export async function deleteAccountAction(formData: FormData) {
  const session = await requireStates(["active"]);
  if (session.isAdmin) {
    redirect(`${myDataPath}?error=admin`);
  }
  if (text(formData, "confirm") !== "yes") {
    redirect(`${myDataPath}?error=confirm`);
  }
  const supabase = await createSupabaseServerClient();
  const result = await deleteAccount({
    customerIds: await loadStripeCustomerIds(supabase, session.personId),
    stripe: () => asSubscriptionClient(createStripe()),
    deleteData: () => supabase.rpc("member_delete_account"),
  });
  if (result !== "deleted") {
    redirect(`${myDataPath}?error=${result === "stripe_failed" ? "stripe" : "delete"}`);
  }
  // The auth user is gone, so Auth answers 404; signOut still clears the cookies.
  await supabase.auth.signOut();
  redirect("/account-deleted");
}

export async function openWhatsAppAction() {
  await requireStates(["active"]);
  const url = whatsappInviteUrl();
  if (!url) {
    redirect(whatsappPath);
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("member_open_whatsapp_invite");
  if (error) {
    fail("whatsapp", error.message, `${whatsappPath}?error=save`);
  }
  redirect(url);
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function fail(what: string, message: string, destination: string): never {
  console.error(`member ${what} failed`, message);
  redirect(destination);
}

function asSubscriptionClient(stripe: Stripe): SubscriptionClient {
  return {
    subscriptions: {
      list: (params) => stripe.subscriptions.list(params),
      cancel: (id) => stripe.subscriptions.cancel(id),
    },
  };
}

function asPortalClient(stripe: Stripe): PortalClient {
  return {
    billingPortal: {
      configurations: {
        list: (params) => stripe.billingPortal.configurations.list(params),
      },
      sessions: {
        create: (params) => stripe.billingPortal.sessions.create(params),
      },
    },
  };
}
