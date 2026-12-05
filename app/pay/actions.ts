"use server";

import { redirect } from "next/navigation";
import { createMembershipCheckout } from "@/lib/checkout";
import { pageFor } from "@/lib/person-state";
import { readPersonState } from "@/lib/read-person-state";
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
  const { data, error } = await supabase
    .from("memberships")
    .select("stripe_customer_id")
    .eq("person_id", session.personId)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("checkout failed", error.message);
    redirect(`${destination}?error=checkout`);
  }

  let result: { ok: true; url: string } | { ok: false };
  try {
    result = await createMembershipCheckout({
      session,
      stripe: asCheckoutClient(createStripe()),
      siteUrl: requireSiteUrl(),
      customerId: data?.stripe_customer_id ?? null,
    });
  } catch (checkoutError) {
    const message = checkoutError instanceof Error ? checkoutError.message : "error";
    console.error("checkout failed", message);
    redirect(`${destination}?error=${message.includes("ban_yearly") ? "price" : "checkout"}`);
  }

  if (!result.ok) {
    redirect(destination);
  }
  redirect(result.url);
}

function asCheckoutClient(stripe: Stripe): CheckoutClient {
  return {
    prices: {
      list: (params) => stripe.prices.list(params),
    },
    checkout: {
      sessions: {
        create: (params) => stripe.checkout.sessions.create(params),
      },
    },
  };
}
