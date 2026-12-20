"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import type Stripe from "stripe";
import { requestAddEmail, type AddEmailRequest } from "@/lib/add-email";
import { requireStates } from "@/lib/guard";
import {
  loadMemberEmails,
  loadStripeCustomer,
  loadStripeCustomerIds,
  whatsappInviteUrl,
} from "@/lib/member-area";
import { emailRemoval, validateProfile } from "@/lib/member-profile";
import { deleteAccount } from "@/lib/my-data";
import { openCustomerPortal, type PortalClient, type PortalResult } from "@/lib/portal";
import { sendSignInMail, signInMailShouldSend } from "@/lib/sign-in";
import { requireSiteUrl } from "@/lib/site";
import { createStripe, subscriptionClient } from "@/lib/stripe";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSecretClient } from "@/lib/supabase-secret";

// Every action checks the session on the server first. The writes go
// through the member_ database functions, which find the person from the
// session again and take no person id from the form. The one exception is
// adding an email (R33): it passes the person of the checked session with
// the secret key, so the browser can never choose the token.

// My Account has three tabs (R32): personal details, membership and
// payments, and login, email and data.
const profilePath = "/members/account";
const membershipPath = "/members/account/membership";
const loginPath = "/members/account/login";
// The mailing lists and the WhatsApp community are cards on the home page.
const homePath = "/members";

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
      firstName: text(formData, "firstName"),
      surname: text(formData, "surname"),
      city: text(formData, "city"),
      country: text(formData, "country"),
      birthDay: text(formData, "birthDay"),
      birthMonth: text(formData, "birthMonth"),
      linkedinUrl: text(formData, "linkedinUrl"),
      privateAreaUrl: text(formData, "privateAreaUrl"),
      whatsapp: text(formData, "whatsapp"),
      localGroups: text(formData, "localGroups"),
    },
    person.best_alumnus === true,
  );
  if (!parsed.ok) {
    redirect(`${profilePath}?error=${parsed.problem}`);
  }
  const { error: saveError } = await supabase.rpc("member_update_profile", {
    p_first_name: parsed.value.firstName,
    p_surname: parsed.value.surname,
    p_whatsapp: parsed.value.whatsapp,
    p_local_group_names: parsed.value.localGroupNames,
    p_city: parsed.value.city,
    p_country: parsed.value.country,
    p_birth_day: parsed.value.birthDay,
    p_birth_month: parsed.value.birthMonth,
    p_linkedin_url: parsed.value.linkedinUrl,
    p_private_area_url: parsed.value.privateAreaUrl,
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
    fail("primary email", error.message, `${loginPath}?error=email`);
  }
  redirect(`${loginPath}?saved=primary`);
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
    redirect(`${loginPath}?error=${check === "not_found" ? "email" : check}`);
  }
  const { error } = await supabase.rpc("member_remove_email", { p_email_id: emailId });
  if (error) {
    fail("remove email", error.message, `${loginPath}?error=email`);
  }
  redirect(`${loginPath}?saved=removed`);
}

// R33. The address waits until the link sent to it is opened.
export async function addEmailAction(formData: FormData) {
  const session = await requireStates(["active"]);
  let result: AddEmailRequest;
  try {
    result = await requestAddEmail({
      secret: createSecretClient(),
      personId: session.personId,
      rawAddress: text(formData, "address"),
      firstName: session.firstName,
      siteUrl: requireSiteUrl(),
      shouldSend: (address) => signInMailShouldSend(address, process.env.SMTP_HOST),
      // After the answer, like a sign-in link, so a free address is not
      // slower than a taken one.
      send: async (mail) => {
        after(() => sendAddEmailMail(mail));
      },
    });
  } catch (error) {
    fail("add email", error instanceof Error ? error.name : "error", `${loginPath}?error=add_email`);
  }
  if (result === "invalid") {
    redirect(`${loginPath}?error=add_email_invalid`);
  }
  if (result === "too_many") {
    redirect(`${loginPath}?error=add_email_too_many`);
  }
  redirect(`${loginPath}?saved=add_email`);
}

// Also for an expired member whose renewal Stripe is still retrying (R43):
// the Renew page sends them here to update the card.
export async function openPortalAction() {
  const session = await requireStates(["active", "expired"]);
  const back = session.state === "expired" ? "/renew?error=portal" : `${membershipPath}?error=portal`;
  const supabase = await createSupabaseServerClient();
  let result: PortalResult;
  try {
    result = await openCustomerPortal({
      stripe: asPortalClient(createStripe()),
      customerId: await loadStripeCustomer(supabase, session.personId),
      siteUrl: requireSiteUrl(),
    });
  } catch (error) {
    fail("portal", error instanceof Error ? error.message : "error", back);
  }
  if (!result.ok) {
    fail("portal", result.reason, back);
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
    fail("list", error.message, `${homePath}?error=save#lists`);
  }
  redirect(`${homePath}?saved=list#lists`);
}

// The button is on My Account (login, email and data), next to the rest of
// the member's data.
export async function turnOffListsAction() {
  await requireStates(["active"]);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("member_turn_off_lists");
  if (error) {
    fail("lists off", error.message, `${loginPath}?error=save`);
  }
  redirect(`${loginPath}?saved=all_off`);
}

// R13. Stripe first, then the database, then sign out. An admin keeps
// their account (decision D); the database function refuses it too.
export async function deleteAccountAction(formData: FormData) {
  const session = await requireStates(["active"]);
  if (session.isAdmin) {
    redirect(`${loginPath}?error=admin`);
  }
  if (text(formData, "confirm") !== "yes") {
    redirect(`${loginPath}?error=confirm`);
  }
  const supabase = await createSupabaseServerClient();
  const result = await deleteAccount({
    customerIds: await loadStripeCustomerIds(supabase, session.personId),
    stripe: () => subscriptionClient(createStripe()),
    deleteData: () => supabase.rpc("member_delete_account"),
  });
  if (result !== "deleted") {
    redirect(`${loginPath}?error=${result === "stripe_failed" ? "stripe" : "delete"}`);
  }
  // The auth user is gone, so Auth answers 404; signOut still clears the cookies.
  await supabase.auth.signOut();
  redirect("/account-deleted");
}

export async function openWhatsAppAction() {
  await requireStates(["active"]);
  const url = whatsappInviteUrl();
  if (!url) {
    redirect(`${homePath}#whatsapp`);
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("member_open_whatsapp_invite");
  if (error) {
    fail("whatsapp", error.message, `${homePath}?error=whatsapp#whatsapp`);
  }
  redirect(url);
}

async function sendAddEmailMail(mail: { to: string; subject: string; text: string }) {
  try {
    await sendSignInMail(mail);
  } catch (error) {
    console.error("add email link not sent", error instanceof Error ? error.name : "error");
  }
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function fail(what: string, message: string, destination: string): never {
  console.error(`member ${what} failed`, message);
  redirect(destination);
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
