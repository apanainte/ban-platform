import { describe, expect, it, vi } from "vitest";
import { whatsappInviteUrl } from "./member-area";
import { emailRemoval, validateProfile } from "./member-profile";
import { openCustomerPortal, portalConfiguration, type PortalClient } from "./portal";

describe("validateProfile (My Account, R32)", () => {
  const draft = {
    firstName: " Synthetic ",
    surname: "Member  Two",
    whatsapp: "0034 600 000 041",
    localGroups: "Synthetic Group",
    city: "Synthetic City",
    country: "Synthetic Country",
    birthDay: "29",
    birthMonth: "2",
    linkedinUrl: "",
    privateAreaUrl: " https://private-area.example.com/u/synthetic ",
  };

  it("trims both name parts and stores the phone in E.164, as the application form does", () => {
    expect(validateProfile(draft, true)).toEqual({
      ok: true,
      value: {
        firstName: "Synthetic",
        surname: "Member Two",
        whatsapp: "+34600000041",
        localGroupNames: ["Synthetic Group"],
        city: "Synthetic City",
        country: "Synthetic Country",
        birthDay: 29,
        birthMonth: 2,
        linkedinUrl: null,
        privateAreaUrl: "https://private-area.example.com/u/synthetic",
      },
    });
  });

  it("requires the location and birthday, and checks the two links (R32)", () => {
    expect(validateProfile({ ...draft, city: " " }, true)).toEqual({ ok: false, problem: "place" });
    expect(validateProfile({ ...draft, birthDay: "31", birthMonth: "6" }, true)).toEqual({
      ok: false,
      problem: "place",
    });
    expect(validateProfile({ ...draft, linkedinUrl: "https://example.com/me" }, true)).toEqual({
      ok: false,
      problem: "linkedin",
    });
    expect(validateProfile({ ...draft, privateAreaUrl: "not a link" }, true)).toEqual({
      ok: false,
      problem: "private_area",
    });
  });

  it("refuses an empty or very long first name or surname (R26)", () => {
    expect(validateProfile({ ...draft, firstName: "  " }, true)).toEqual({ ok: false, problem: "name" });
    expect(validateProfile({ ...draft, surname: "" }, true)).toEqual({ ok: false, problem: "name" });
    expect(validateProfile({ ...draft, surname: "x".repeat(101) }, true)).toEqual({
      ok: false,
      problem: "name",
    });
  });

  it("refuses a phone without a country code", () => {
    expect(validateProfile({ ...draft, whatsapp: "600000041" }, true)).toEqual({
      ok: false,
      problem: "whatsapp",
    });
  });

  it("needs a local group from a BEST alumnus only", () => {
    const none = { ...draft, localGroups: "" };
    expect(validateProfile(none, true)).toEqual({ ok: false, problem: "groups" });
    expect(validateProfile(none, false).ok).toBe(true);
  });

  it("reads a typed list and drops empty and repeated names", () => {
    const result = validateProfile({ ...draft, localGroups: "Rome, , rome, Athens" }, true);
    expect(result.ok && result.value.localGroupNames).toEqual(["Rome", "Athens"]);
    expect(validateProfile({ ...draft, localGroups: "x".repeat(81) }, true)).toEqual({
      ok: false,
      problem: "group_list",
    });
  });
});

describe("emailRemoval (R10)", () => {
  const emails = [
    { id: "a", address: "synthetic.a@example.com", isPrimary: true },
    { id: "b", address: "synthetic.b@example.com", isPrimary: false },
  ];

  it("removes another email of the member", () => {
    expect(emailRemoval(emails, "b", "synthetic.a@example.com")).toBe("ok");
    expect(emailRemoval(emails, "a", "synthetic.b@example.com")).toBe("ok");
  });

  it("never removes the email the member is signed in with", () => {
    expect(emailRemoval(emails, "a", "Synthetic.A@example.com")).toBe("signed_in");
  });

  it("never removes the last email", () => {
    expect(emailRemoval([emails[0]], "a", "synthetic.b@example.com")).toBe("last");
  });

  it("refuses an email that is not the member's", () => {
    expect(emailRemoval(emails, "c", "synthetic.a@example.com")).toBe("not_found");
  });
});

function portalStripe(metadata: Record<string, string> | null) {
  const list = vi.fn(async () => ({ data: [{ id: "bpc_other", metadata: null }, { id: "bpc_ban", metadata }] }));
  const create = vi.fn(async () => ({ url: "https://billing.stripe.com/p/session/test" }));
  const stripe: PortalClient = { billingPortal: { configurations: { list }, sessions: { create } } };
  return { stripe, list, create };
}

describe("openCustomerPortal (R10)", () => {
  it("does not call Stripe without a stored customer", async () => {
    const { stripe, list, create } = portalStripe(portalConfiguration.metadata);
    const result = await openCustomerPortal({
      stripe,
      customerId: null,
      siteUrl: "https://site.example.com",
    });
    expect(result).toEqual({ ok: false, reason: "no_customer" });
    expect(list).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("opens our configuration for the stored customer and returns to the profile", async () => {
    const { stripe, create } = portalStripe(portalConfiguration.metadata);
    const result = await openCustomerPortal({
      stripe,
      customerId: "cus_m4",
      siteUrl: "https://site.example.com",
    });
    expect(result).toEqual({ ok: true, url: "https://billing.stripe.com/p/session/test" });
    expect(create).toHaveBeenCalledWith({
      customer: "cus_m4",
      configuration: "bpc_ban",
      return_url: "https://site.example.com/members/account/membership",
    });
  });

  it("says the portal is not set up when stripe:setup has not run", async () => {
    const { stripe, create } = portalStripe(null);
    const result = await openCustomerPortal({
      stripe,
      customerId: "cus_m4",
      siteUrl: "https://site.example.com",
    });
    expect(result).toEqual({ ok: false, reason: "not_set_up" });
    expect(create).not.toHaveBeenCalled();
  });

  it("lets members change the card and cancel at the period end, but not change the plan", () => {
    expect(portalConfiguration.features).toMatchObject({
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
      invoice_history: { enabled: true },
      subscription_update: { enabled: false },
    });
  });
});

describe("whatsappInviteUrl (R12)", () => {
  it("takes only an https link and treats anything else as not set", () => {
    expect(whatsappInviteUrl(" https://chat.whatsapp.com/example ")).toBe(
      "https://chat.whatsapp.com/example",
    );
    expect(whatsappInviteUrl(undefined)).toBeNull();
    expect(whatsappInviteUrl("")).toBeNull();
    expect(whatsappInviteUrl("http://chat.whatsapp.com/example")).toBeNull();
  });
});
