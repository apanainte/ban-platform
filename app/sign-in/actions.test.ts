import { after } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signInCodeError, signInMessage } from "@/lib/messages";
import { signInCodeMinMs } from "@/lib/sign-in";
import { requestSignInAction, verifySignInCodeAction } from "./actions";

const { requestSignInLink, verifySignInCode } = vi.hoisted(() => ({
  requestSignInLink: vi.fn(),
  verifySignInCode: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));

vi.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: async () => ({ role: "auth" }),
}));

vi.mock("next/server", () => ({
  after: vi.fn(),
}));

vi.mock("@/lib/sign-in", async () => {
  const actual = await vi.importActual<typeof import("@/lib/sign-in")>("@/lib/sign-in");
  return {
    ...actual,
    requestSignInLink: (...args: unknown[]) => requestSignInLink(...args),
    verifySignInCode: (...args: unknown[]) => verifySignInCode(...args),
  };
});

vi.mock("@/lib/supabase-secret", () => ({
  createSecretClient: () => ({ role: "secret" }),
}));

describe("requestSignInAction", () => {
  beforeEach(() => {
    requestSignInLink.mockReset();
    vi.mocked(after).mockReset();
  });

  it("returns the sentence before the lookup or the send", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    requestSignInLink.mockImplementation(() => gate.then(() => ({ sent: true })));

    const form = new FormData();
    form.set("email", "synthetic.person.01@example.com");
    const result = await requestSignInAction({ message: "" }, form);

    expect(result).toEqual({ message: signInMessage, email: "synthetic.person.01@example.com" });
    expect(requestSignInLink).not.toHaveBeenCalled();

    const scheduled = vi.mocked(after).mock.calls[0]?.[0];
    if (typeof scheduled !== "function") {
      throw new Error("after was not given a function");
    }
    const work = scheduled();
    expect(requestSignInLink).toHaveBeenCalledTimes(1);

    let finished = false;
    void Promise.resolve(work).then(() => {
      finished = true;
    });
    await Promise.resolve();
    expect(finished).toBe(false);

    release();
    await work;
    await Promise.resolve();
    expect(finished).toBe(true);
  });
});

// R45: a wrong code, an unknown address and a blocked code get one answer,
// never sooner than the fixed minimum time (ADR-028).
describe("verifySignInCodeAction", () => {
  beforeEach(() => {
    verifySignInCode.mockReset();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("answers a refused code with the one sentence, after the minimum time", async () => {
    verifySignInCode.mockResolvedValue(false);
    const form = new FormData();
    form.set("email", "nobody@example.com");
    form.set("code", "123456");
    let answer: { error: string } | null = null;
    const pending = verifySignInCodeAction({ error: "" }, form).then((result) => {
      answer = result;
    });
    await vi.advanceTimersByTimeAsync(signInCodeMinMs - 10);
    expect(answer).toBeNull();
    await vi.advanceTimersByTimeAsync(20);
    await pending;
    expect(answer).toEqual({ error: signInCodeError });
  });

  it("gives the same answer when the check itself fails", async () => {
    verifySignInCode.mockRejectedValue(new Error("database down"));
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const form = new FormData();
    form.set("email", "synthetic.person.01@example.com");
    form.set("code", "123456");
    const pending = verifySignInCodeAction({ error: "" }, form);
    await vi.advanceTimersByTimeAsync(signInCodeMinMs);
    expect(await pending).toEqual({ error: signInCodeError });
    expect(errors).toHaveBeenCalledWith("sign-in code failed", "Error");
    errors.mockRestore();
  });
});
