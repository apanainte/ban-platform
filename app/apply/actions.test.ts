import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyTooManyError } from "@/lib/apply-limits";
import { spamTrapField } from "@/lib/spam-trap";
import { submitApplicationAction } from "./actions";

const { reserveApplyTry, submitApplication, createSecretClient } = vi.hoisted(() => ({
  reserveApplyTry: vi.fn(),
  submitApplication: vi.fn(),
  createSecretClient: vi.fn(() => ({ role: "secret" })),
}));

class Redirected extends Error {}

vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Redirected();
  }),
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "192.0.2.1" }),
}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/outbox-mailer", () => ({ sendPendingOutbox: vi.fn() }));
vi.mock("@/lib/supabase-secret", () => ({ createSecretClient }));
vi.mock("@/lib/apply", () => ({ submitApplication }));
vi.mock("@/lib/apply-limits", async () => {
  const actual = await vi.importActual<typeof import("@/lib/apply-limits")>("@/lib/apply-limits");
  return { ...actual, reserveApplyTry };
});

function validForm(): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries({
    firstName: "Synthetic",
    surname: "Applicant",
    city: "Synthetic City",
    country: "Synthetic Country",
    birthDay: "7",
    birthMonth: "3",
    email: "synthetic.r46@example.com",
    whatsapp: "+34600000099",
    bestAlumnus: "yes",
    localGroups: "Lisbon",
    consent: "yes",
    agreement: "yes",
  })) {
    form.set(name, value);
  }
  return form;
}

// R47.
describe("submitApplicationAction limits", () => {
  beforeEach(() => {
    vi.mocked(redirect).mockClear();
    reserveApplyTry.mockReset();
    submitApplication.mockReset();
    createSecretClient.mockClear();
  });

  it("answers a filled-in spam trap with the normal page and saves nothing", async () => {
    const form = validForm();
    form.set(spamTrapField, "https://spam.example.com");
    await expect(submitApplicationAction({ errors: {} }, form)).rejects.toBeInstanceOf(Redirected);
    expect(redirect).toHaveBeenCalledWith("/apply/received");
    expect(createSecretClient).not.toHaveBeenCalled();
    expect(submitApplication).not.toHaveBeenCalled();
  });

  it("refuses over the limit and saves nothing", async () => {
    reserveApplyTry.mockResolvedValue(false);
    const state = await submitApplicationAction({ errors: {} }, validForm());
    expect(state).toEqual({ errors: { form: applyTooManyError } });
    expect(reserveApplyTry).toHaveBeenCalledWith({ role: "secret" }, "192.0.2.1");
    expect(submitApplication).not.toHaveBeenCalled();
  });

  it("does not count a form with errors", async () => {
    const form = validForm();
    form.delete("email");
    const state = await submitApplicationAction({ errors: {} }, form);
    expect(state.errors.email).toBeTruthy();
    expect(reserveApplyTry).not.toHaveBeenCalled();
  });

  it("saves a form within the limit", async () => {
    reserveApplyTry.mockResolvedValue(true);
    submitApplication.mockResolvedValue("created");
    await expect(submitApplicationAction({ errors: {} }, validForm())).rejects.toBeInstanceOf(Redirected);
    expect(submitApplication).toHaveBeenCalledTimes(1);
    expect(redirect).toHaveBeenCalledWith("/apply/received");
  });
});
