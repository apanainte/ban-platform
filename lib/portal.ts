// The Stripe Customer Portal (R10). npm run stripe:setup creates our
// configuration once; every session names it, so the sandbox default
// configuration, whatever it allows, is never used.

export const portalMetadata = { ban: "member_portal" } as const;

export const portalConfiguration = {
  metadata: { ...portalMetadata },
  features: {
    payment_method_update: { enabled: true },
    subscription_cancel: { enabled: true, mode: "at_period_end" as const },
    invoice_history: { enabled: true },
    subscription_update: { enabled: false },
    customer_update: { enabled: false },
  },
};

type ConfigurationList = {
  data: { id: string; metadata: Record<string, string> | null }[];
};

export type PortalClient = {
  billingPortal: {
    configurations: {
      list: (params: { active: boolean; limit: number }) => Promise<ConfigurationList>;
    };
    sessions: {
      create: (params: {
        customer: string;
        configuration: string;
        return_url: string;
      }) => Promise<{ url: string }>;
    };
  };
};

export function findPortalConfiguration(list: ConfigurationList): string | null {
  const found = list.data.find((item) => item.metadata?.ban === portalMetadata.ban);
  return found?.id ?? null;
}

export type PortalResult = { ok: true; url: string } | { ok: false; reason: "no_customer" | "not_set_up" };

// No stored customer means nothing to manage, and Stripe is not called.
export async function openCustomerPortal(input: {
  stripe: PortalClient;
  customerId: string | null;
  siteUrl: string;
}): Promise<PortalResult> {
  if (!input.customerId) {
    return { ok: false, reason: "no_customer" };
  }
  const configuration = findPortalConfiguration(
    await input.stripe.billingPortal.configurations.list({ active: true, limit: 100 }),
  );
  if (!configuration) {
    return { ok: false, reason: "not_set_up" };
  }
  const session = await input.stripe.billingPortal.sessions.create({
    customer: input.customerId,
    configuration,
    return_url: `${input.siteUrl}/members/account/membership`,
  });
  return { ok: true, url: session.url };
}
