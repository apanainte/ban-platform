import { describe, expect, it } from "vitest";
import {
  isManualPaymentMethod,
  manualPaymentMethods,
  takesBankReference,
} from "./admin-membership";

// R6 and R44: the ways an admin records a payment by hand.
describe("payment methods an admin can record (R6, R44)", () => {
  it("offers bank transfer, cash, waived and manual, and nothing else", () => {
    expect(manualPaymentMethods).toEqual([
      "bank_transfer",
      "cash",
      "waived",
      "manual",
    ]);
    for (const method of manualPaymentMethods) {
      expect(isManualPaymentMethod(method)).toBe(true);
    }
    expect(isManualPaymentMethod("stripe")).toBe(false);
    expect(isManualPaymentMethod("")).toBe(false);
    expect(isManualPaymentMethod("Cash")).toBe(false);
  });

  it("takes a bank reference only for a bank transfer or a manual payment", () => {
    expect(takesBankReference("bank_transfer")).toBe(true);
    expect(takesBankReference("manual")).toBe(true);
    expect(takesBankReference("cash")).toBe(false);
    expect(takesBankReference("waived")).toBe(false);
  });
});
