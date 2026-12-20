"use server";

import { redirect } from "next/navigation";
import { createMembershipCheckout } from "@/lib/checkout";
import { pageFor } from "@/lib/person-state";
import { readPersonState } from "@/lib/read-person-state";
import { renewalIsRetrying } from "@/lib/renewal-retry";
import { requireSiteUrl } from "@/lib/site";
import { createStripe } from "@/lib/stripe";
import { createSecretClient } from "@/lib/supabase-secret";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import type { CheckoutClient } from "@/lib/checkout";
import type Stripe from "stripe";

export async function startCheckoutAction() {
  const supabase = await createSupabaseServerClient();
  const session = await readPersonState(supabase, createSecretClient());
  if (!session.signedIn) {
    redirect("/sign-in");
  }

  const destination = pageFor(session);
  // R43: while Stripe retries a failed renewal, a new payment could charge
  // twice; the Renew page offers the card update instead.
  if (session.state === "expired" && (await renewalIsRetrying(supabase, session.personId))) {
    redirect(destination);
  }
  const secret = createSecretClient();
  const [{ data, error }, person] = await Promise.all([
    supabase
      .from("memberships")
      .select("stripe_customer_id")
      .eq("person_id", session.personId)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    secret.from("people").select("stripe_customer_id").eq("id", session.personId).maybeSingle(),
  ]);
  if (error || person.error) {
    console.error("checkout failed", error?.message ?? person.error?.message);
    redirect(`${destination}?error=checkout`);
  }

  let result: Awaited<ReturnType<typeof createMembershipCheckout>>;
  try {
    result = await createMembershipCheckout({
      session,
      stripe: asCheckoutClient(createStripe()),
      siteUrl: requireSiteUrl(),
      customerId: data?.stripe_customer_id ?? person.data?.stripe_customer_id ?? null,
    });
  } catch (checkoutError) {
    const message = checkoutError instanceof Error ? checkoutError.message : "error";
    console.error("checkout failed", message);
    redirect(`${destination}?error=${message.includes("ban_yearly") ? "price" : "checkout"}`);
  }

  if ("customerCreated" in result && result.customerCreated) {
    const { error: saveError } = await secret.rpc("remember_stripe_customer", {
      p_person_id: session.personId,
      p_customer_id: result.customerId,
    });
    if (saveError) {
      console.error("checkout failed", saveError.message);
      redirect(`${destination}?error=checkout`);
    }
  }

  if (!result.ok) {
    redirect("pending" in result && result.pending ? "/pay/success" : destination);
  }
  redirect(result.url);
}

function asCheckoutClient(stripe: Stripe): CheckoutClient {
  return {
    prices: {
      list: (params) => stripe.prices.list(params),
    },
    customers: {
      create: (params) => stripe.customers.create(params),
    },
    subscriptions: {
      list: (params) => stripe.subscriptions.list(params),
    },
    checkout: {
      sessions: {
        list: (params) => stripe.checkout.sessions.list(params),
        create: (params) => stripe.checkout.sessions.create(params),
      },
    },
  };
}
