import { cancelRenewalsThen, type SubscriptionClient } from "./stripe";

// My data (R13). Account deletion cancels the renewal in Stripe first
// (decision C), then one database function empties the person (decision B).
// The order is cancelRenewalsThen in lib/stripe.ts, shared with suspending.

export type DeletionResult = "deleted" | "stripe_failed" | "delete_failed";

export async function deleteAccount(input: {
  customerIds: string[];
  stripe: () => SubscriptionClient;
  deleteData: () => PromiseLike<{ error: { message: string } | null }>;
}): Promise<DeletionResult> {
  const result = await cancelRenewalsThen({
    what: "account deletion",
    customerIds: input.customerIds,
    stripe: input.stripe,
    write: input.deleteData,
  });
  if (result === "done") {
    return "deleted";
  }
  return result === "stripe_failed" ? "stripe_failed" : "delete_failed";
}

export function myDataFileName(now: Date): string {
  return `ban-my-data-${now.toISOString().slice(0, 10)}.json`;
}
