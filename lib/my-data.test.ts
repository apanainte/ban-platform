import { describe, expect, it, vi } from "vitest";
import { deleteAccount, myDataFileName } from "./my-data";
import { cancelCustomerSubscriptions, type SubscriptionClient } from "./stripe";

type Page = { data: { id: string; status: string }[]; has_more: boolean };

function fakeStripe(pages: Record<string, Page[]>, failOn?: string) {
  const calls: string[] = [];
  const list = vi.fn(async (params: { customer: string; starting_after?: string }) => {
    const customerPages = pages[params.customer] ?? [{ data: [], has_more: false }];
    const index = params.starting_after
      ? customerPages.findIndex((page) => page.data.some((s) => s.id === params.starting_after)) + 1
      : 0;
    return customerPages[index];
  });
  const cancel = vi.fn(async (id: string) => {
    if (id === failOn) {
      throw new Error("stripe is down");
    }
    calls.push(`cancel ${id}`);
  });
  const stripe: SubscriptionClient = { subscriptions: { list, cancel } };
  return { stripe, list, cancel, calls };
}

describe("cancelCustomerSubscriptions (R13, decision C)", () => {
  it("cancels every live subscription of each stored customer once, and skips finished ones", async () => {
    const { stripe, list, cancel } = fakeStripe({
      cus_a: [
        {
          data: [
            { id: "sub_active", status: "active" },
            { id: "sub_done", status: "canceled" },
          ],
          has_more: true,
        },
        {
          data: [
            { id: "sub_past_due", status: "past_due" },
            { id: "sub_expired", status: "incomplete_expired" },
          ],
          has_more: false,
        },
      ],
      cus_b: [{ data: [{ id: "sub_incomplete", status: "incomplete" }], has_more: false }],
    });
    const cancelled = await cancelCustomerSubscriptions(stripe, ["cus_a", "cus_b", "cus_a"]);
    expect(cancelled).toEqual(["sub_active", "sub_past_due", "sub_incomplete"]);
    expect(cancel).toHaveBeenCalledTimes(3);
    expect(list).toHaveBeenCalledTimes(3);
    expect(list).toHaveBeenCalledWith({ customer: "cus_a", status: "all", limit: 100 });
    expect(list).toHaveBeenCalledWith({
      customer: "cus_a",
      status: "all",
      limit: 100,
      starting_after: "sub_done",
    });
  });
});

describe("deleteAccount (R13)", () => {
  it("cancels in Stripe before it deletes the data", async () => {
    const { stripe, calls } = fakeStripe({
      cus_a: [{ data: [{ id: "sub_active", status: "active" }], has_more: false }],
    });
    const deleteData = vi.fn(async () => {
      calls.push("delete data");
      return { error: null };
    });
    expect(await deleteAccount({ customerIds: ["cus_a"], stripe: () => stripe, deleteData })).toBe(
      "deleted",
    );
    expect(calls).toEqual(["cancel sub_active", "delete data"]);
  });

  it("changes nothing when Stripe fails", async () => {
    const { stripe } = fakeStripe(
      { cus_a: [{ data: [{ id: "sub_active", status: "active" }], has_more: false }] },
      "sub_active",
    );
    const deleteData = vi.fn(async () => ({ error: null }));
    expect(await deleteAccount({ customerIds: ["cus_a"], stripe: () => stripe, deleteData })).toBe(
      "stripe_failed",
    );
    expect(deleteData).not.toHaveBeenCalled();
  });

  it("changes nothing when the Stripe key is missing", async () => {
    const deleteData = vi.fn(async () => ({ error: null }));
    const result = await deleteAccount({
      customerIds: ["cus_a"],
      stripe: () => {
        throw new Error("STRIPE_SECRET_KEY must start with sk_test_.");
      },
      deleteData,
    });
    expect(result).toBe("stripe_failed");
    expect(deleteData).not.toHaveBeenCalled();
  });

  it("does not call Stripe for a member with no stored customer", async () => {
    const stripe = vi.fn();
    const deleteData = vi.fn(async () => ({ error: null }));
    expect(await deleteAccount({ customerIds: [], stripe, deleteData })).toBe("deleted");
    expect(stripe).not.toHaveBeenCalled();
  });

  it("reports a database refusal", async () => {
    const deleteData = vi.fn(async () => ({ error: { message: "admin cannot delete" } }));
    expect(await deleteAccount({ customerIds: [], stripe: vi.fn(), deleteData })).toBe(
      "delete_failed",
    );
  });
});

describe("myDataFileName (R13)", () => {
  it("names the download after the UTC day", () => {
    expect(myDataFileName(new Date("2026-12-06T23:30:00.000Z"))).toBe("ban-my-data-2026-12-06.json");
  });
});
