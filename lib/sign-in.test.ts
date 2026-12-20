import { afterEach, describe, expect, it, vi } from "vitest";
import { signInMessage } from "./messages";
import {
  cleanSignInCode,
  confirmLink,
  signInCodeMaxFailures,
  signInCodeTriesAllow,
  signInCodeWindowMs,
  signInFormAnswer,
  signInHourMax,
  signInMail,
  signInMailShouldSend,
  signInSendAllowed,
} from "./sign-in";

const now = new Date("2026-12-09T12:00:00.000Z");
const ago = (ms: number) => new Date(now.getTime() - ms);

describe("signInSendAllowed", () => {
  it("allows the first link and blocks a second inside the same minute", () => {
    expect(signInSendAllowed([], now)).toBe(true);
    expect(signInSendAllowed([ago(59_000)], now)).toBe(false);
    expect(signInSendAllowed([ago(60_000)], now)).toBe(true);
    expect(signInSendAllowed([ago(61_000)], now)).toBe(true);
  });

  it("allows five links an hour and blocks the sixth", () => {
    const four = [1, 2, 3, 4].map((minutes) => ago(minutes * 60_000 + 30_000));
    const five = [...four, ago(5 * 60_000 + 30_000)];
    expect(four).toHaveLength(4);
    expect(signInSendAllowed(four, now)).toBe(true);
    expect(five).toHaveLength(signInHourMax);
    expect(signInSendAllowed(five, now)).toBe(false);
    const exactlyOneHour = [1, 2, 3, 4, 5].map(() => ago(60 * 60_000));
    expect(signInSendAllowed(exactlyOneHour, now)).toBe(true);
  });
});

// R45: at most 5 wrong codes per email in 15 minutes.
describe("signInCodeTriesAllow", () => {
  it("allows up to four wrong codes and stops at the fifth", () => {
    expect(signInCodeMaxFailures).toBe(5);
    const four = [1, 2, 3, 4].map((m) => ago(m * 60 * 1000));
    expect(signInCodeTriesAllow(four, now)).toBe(true);
    expect(signInCodeTriesAllow([...four, ago(30 * 1000)], now)).toBe(false);
  });

  it("forgets a wrong code exactly 15 minutes old", () => {
    const five = [1, 2, 3, 4].map((m) => ago(m * 60 * 1000));
    expect(signInCodeTriesAllow([...five, ago(signInCodeWindowMs)], now)).toBe(true);
    expect(signInCodeTriesAllow([...five, ago(signInCodeWindowMs - 1)], now)).toBe(false);
  });
});

describe("cleanSignInCode", () => {
  it("takes six digits, with or without spaces, and nothing else", () => {
    expect(cleanSignInCode("042917")).toBe("042917");
    expect(cleanSignInCode(" 042 917 ")).toBe("042917");
    expect(cleanSignInCode("42917")).toBeNull();
    expect(cleanSignInCode("0429170")).toBeNull();
    expect(cleanSignInCode("04291a")).toBeNull();
    expect(cleanSignInCode("")).toBeNull();
  });
});

describe("signInMailShouldSend", () => {
  it("sends a reserved domain only to the local catcher", () => {
    expect(signInMailShouldSend("synthetic.person.01@example.com", "smtp.gmail.com")).toBe(false);
    expect(signInMailShouldSend("synthetic.person.01@example.com", undefined)).toBe(false);
    expect(signInMailShouldSend("x@users.invalid", "smtp.gmail.com")).toBe(false);
    expect(signInMailShouldSend("synthetic.person.01@example.com", "127.0.0.1")).toBe(true);
    expect(signInMailShouldSend("synthetic.person.01@example.com", " localhost ")).toBe(true);
    expect(signInMailShouldSend("someone+pay@gmail.com", "smtp.gmail.com")).toBe(true);
  });
});

describe("sign-in mail", () => {
  it("addresses the real email and puts the confirm link in the body", () => {
    const magic = confirmLink("http://127.0.0.1:3000", "tok+en");
    // R45: the link opens the page with the "Sign in" button.
    expect(magic).toBe("http://127.0.0.1:3000/sign-in/confirm?token_hash=tok%2Ben");
    const mail = signInMail("synthetic.person.01@example.com", "Synthetic Person 01", magic, "042917");
    expect(mail.to).toBe("synthetic.person.01@example.com");
    expect(mail.text).toContain(magic);
    expect(mail.text).toContain("042917");
    expect(mail.text).not.toContain("@users.invalid");
    expect(mail.subject).toBe("BEST Alumni Network - Your sign-in link");
  });
});

describe("signInFormAnswer", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("gives one answer for a sent link, a silent request, and a failure", async () => {
    const sent = await signInFormAnswer(async () => ({ sent: true }));
    const silent = await signInFormAnswer(async () => ({ sent: false }));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = await signInFormAnswer(async () => {
      throw new Error("failed for synthetic.person.01@example.com");
    });
    expect(sent).toEqual({ message: signInMessage });
    expect(silent).toEqual(sent);
    expect(failed).toEqual(sent);
    const logged = errorSpy.mock.calls.flat().join(" ");
    expect(logged).toContain("Error");
    expect(logged).not.toContain("@");
    expect(logged).not.toContain("synthetic");
  });
});
