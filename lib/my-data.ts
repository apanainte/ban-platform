import { finishedSubscription } from "./stripe";

// My data (R13). Account deletion runs in this order: Stripe first, where
// every live subscription of the stored customers is cancelled at once,
// with no refund (decision C). If Stripe fails, the database is not
// touched. Then one database function empties the person (decision B).

export type SubscriptionClient = {
  subscriptions: {
    list: (params: {
      customer: string;
      status: "all";
      limit: number;
      starting_after?: string;
    }) => Promise<{ data: { id: string; status: string }[]; has_more: boolean }>;
    cancel: (id: string) => Promise<unknown>;
  };
};

export async function cancelCustomerSubscriptions(
  stripe: SubscriptionClient,
  customerIds: string[],
): Promise<string[]> {
  const cancelled: string[] = [];
  for (const customer of new Set(customerIds)) {
    let startingAfter: string | undefined;
    do {
      const page = await stripe.subscriptions.list({
        customer,
        status: "all",
        limit: 100,
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      });
      for (const subscription of page.data) {
        if (!finishedSubscription.has(subscription.status)) {
          await stripe.subscriptions.cancel(subscription.id);
          cancelled.push(subscription.id);
        }
      }
      startingAfter = page.has_more ? page.data.at(-1)?.id : undefined;
    } while (startingAfter);
  }
  return cancelled;
}

export type DeletionResult = "deleted" | "stripe_failed" | "delete_failed";

// The Stripe client is made only when there is a customer, so a member who
// never paid through Stripe is deleted without a Stripe key.
export async function deleteAccount(input: {
  customerIds: string[];
  stripe: () => SubscriptionClient;
  deleteData: () => PromiseLike<{ error: { message: string } | null }>;
}): Promise<DeletionResult> {
  if (input.customerIds.length > 0) {
    try {
      await cancelCustomerSubscriptions(input.stripe(), input.customerIds);
    } catch (error) {
      console.error("account deletion: stripe failed", error instanceof Error ? error.message : "error");
      return "stripe_failed";
    }
  }
  const { error } = await input.deleteData();
  if (error) {
    console.error("account deletion failed", error.message);
    return "delete_failed";
  }
  return "deleted";
}

export function myDataFileName(now: Date): string {
  return `ban-my-data-${now.toISOString().slice(0, 10)}.json`;
}
