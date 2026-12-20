import { after } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signInMessage } from "@/lib/messages";
import { requestSignInAction } from "./actions";

const { requestSignInLink } = vi.hoisted(() => ({
  requestSignInLink: vi.fn(),
}));

vi.mock("next/server", () => ({
  after: vi.fn(),
}));

vi.mock("@/lib/sign-in", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/sign-in")>("@/lib/sign-in");
  return {
    ...actual,
    requestSignInLink: (...args: unknown[]) => requestSignInLink(...args),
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
    requestSignInLink.mockImplementation(() =>
      gate.then(() => ({ sent: true })),
    );

    const form = new FormData();
    form.set("email", "synthetic.person.01@example.com");
    const result = await requestSignInAction({ message: "" }, form);

    expect(result).toEqual({ message: signInMessage });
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
