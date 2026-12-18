import { describe, expect, it } from "vitest";
import {
  parseLocalGroups,
  personalEmailError,
  validateApplication,
  normaliseWhatsApp,
  type ApplicationDraft,
} from "./application";


function draft(overrides: Partial<ApplicationDraft> = {}): ApplicationDraft {
  return {
    firstName: "Synthetic",
    surname: "Applicant",
    city: "Synthetic City",
    country: "Synthetic Country",
    birthDay: "29",
    birthMonth: "2",
    email: "Synthetic.Applicant@example.com",
    whatsapp: "+34 600 000 099",
    bestAlumnus: "yes",
    connectionNote: "",
    localGroups: "Synthetic Group",
    linkedinUrl: "https://www.linkedin.com/in/synthetic-applicant",
    privateAreaUrl: "",
    comments: "",
    consent: true,
    agreement: true,
    ...overrides,
  };
}

describe("WhatsApp numbers", () => {
  it("stores a country code in E.164", () => {
    expect(normaliseWhatsApp("+34 600 000 001")).toBe("+34600000001");
    expect(normaliseWhatsApp("0034 600 000 001")).toBe("+34600000001");
    expect(normaliseWhatsApp("(+34) 600-000-001")).toBe("+34600000001");
  });

  it("does not guess a country when the number has no prefix", () => {
    expect(normaliseWhatsApp("600 000 001")).toBeNull();
    expect(normaliseWhatsApp("34600000001")).toBeNull();
    expect(normaliseWhatsApp("not a phone")).toBeNull();
  });
});

describe("local groups typed as text", () => {
  it("splits a list on commas, semicolons and new lines, and drops repeats", () => {
    expect(parseLocalGroups("Bucharest, Athens,Lisbon")).toEqual(["Bucharest", "Athens", "Lisbon"]);
    expect(parseLocalGroups(" Rome ;  Tor   Vergata\nrome, ,")).toEqual(["Rome", "Tor Vergata"]);
    expect(parseLocalGroups("   ")).toEqual([]);
  });

  it("refuses a very long name or more than ten groups", () => {
    expect(parseLocalGroups("x".repeat(81))).toBeNull();
    expect(parseLocalGroups(Array.from({ length: 11 }, (_, i) => `Group ${i}`).join(", "))).toBeNull();
  });
});

describe("application form", () => {
  it("refuses every @bestalumni.net address with the same error", () => {
    for (const email of [
      "synthetic.person.01@bestalumni.net",
      "Synthetic.New.M2@BESTALUMNI.NET",
    ]) {
      const result = validateApplication(draft({ email }));
      expect(result.ok).toBe(false);
      if (result.ok) {
        continue;
      }
      expect(result.errors.email).toBe(personalEmailError);
    }
  });

  it("accepts an alumnus and lowercases the email", () => {
    const result = validateApplication(draft());
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.email).toBe("synthetic.applicant@example.com");
    expect(result.value.whatsapp).toBe("+34600000099");
    expect(result.value.bestAlumnus).toBe(true);
    expect(result.value.connectionNote).toBeNull();
    expect(result.value.localGroupNames).toEqual(["Synthetic Group"]);
  });

  it("still accepts someone who is not a BEST alumnus, with the connection answer", () => {
    const result = validateApplication(
      draft({
        bestAlumnus: "no",
        connectionNote: " I helped at a local project week. ",
        localGroups: "",
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.bestAlumnus).toBe(false);
    expect(result.value.connectionNote).toBe("I helped at a local project week.");
    expect(result.value.localGroupNames).toEqual([]);
  });

  it("requires the connection answer only when the person is not an alumnus", () => {
    const missing = validateApplication(
      draft({ bestAlumnus: "no", connectionNote: "  ", localGroups: "" }),
    );
    expect(missing.ok).toBe(false);
    if (missing.ok) {
      return;
    }
    expect(missing.errors.connectionNote).toMatch(/connected/i);
  });

  it("requires a local group only for an alumnus", () => {
    const missing = validateApplication(draft({ localGroups: " , " }));
    expect(missing.ok).toBe(false);
    if (missing.ok) {
      return;
    }
    expect(missing.errors.localGroups).toMatch(/local BEST group/i);
  });

  it("stops a URL that is not a LinkedIn profile", () => {
    for (const linkedinUrl of [
      "https://example.com/in/someone",
      "https://linkedin.com/company/ban",
      "http://www.linkedin.com/in/someone",
      "https://www.linkedin.com/in/some one",
      "not a url",
    ]) {
      const result = validateApplication(draft({ linkedinUrl }));
      expect(result.ok).toBe(false);
      if (result.ok) {
        continue;
      }
      expect(result.errors.linkedinUrl).toMatch(/LinkedIn/);
    }
  });

  it("accepts an application without LinkedIn", () => {
    const result = validateApplication(draft({ linkedinUrl: "  " }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.linkedinUrl).toBeNull();
    }
  });

  it("keeps the connection answer and the comments of an alumnus when given", () => {
    const result = validateApplication(
      draft({
        connectionNote: " No access to the Private Area. Synthetic referral names. ",
        comments: " A synthetic comment. ",
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.connectionNote).toBe(
      "No access to the Private Area. Synthetic referral names.",
    );
    expect(result.value.comments).toBe("A synthetic comment.");
  });

  it("stores no comments when the box is empty, and stops a very long one", () => {
    const empty = validateApplication(draft());
    expect(empty.ok && empty.value.comments).toBeNull();
    const long = validateApplication(draft({ comments: "x".repeat(2001) }));
    expect(long.ok).toBe(false);
    if (!long.ok) {
      expect(long.errors.comments).toMatch(/shorter/);
    }
  });

  it("asks for a first name and a surname, each tidied (R26)", () => {
    const tidy = validateApplication(draft({ firstName: "  Ana  Maria ", surname: " Synthetic   Pop " }));
    expect(tidy.ok && [tidy.value.firstName, tidy.value.surname]).toEqual(["Ana Maria", "Synthetic Pop"]);

    const missing = validateApplication(draft({ firstName: " ", surname: "" }));
    expect(missing.ok).toBe(false);
    expect(!missing.ok && missing.errors).toMatchObject({
      firstName: "Enter your first name.",
      surname: "Enter your surname.",
    });

    const long = validateApplication(draft({ surname: "x".repeat(101) }));
    expect(!long.ok && long.errors.surname).toBe("Use a shorter surname.");
  });

  it("requires the agreement to the Statutes and the fee", () => {
    const refused = validateApplication(draft({ agreement: false }));
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.errors.agreement).toMatch(/Statutes/);
    }
  });

  it("accepts a LinkedIn profile with or without www and a trailing slash", () => {
    expect(
      validateApplication(
        draft({ linkedinUrl: "https://linkedin.com/in/synthetic-applicant/" }),
      ).ok,
    ).toBe(true);
  });

  it("requires consent and a usable private-area link when one is given", () => {
    const refused = validateApplication(draft({ consent: false }));
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.errors.consent).toMatch(/Consent/);
    }

    const badLink = validateApplication(draft({ privateAreaUrl: "private-area.example.com/u/a" }));
    expect(badLink.ok).toBe(false);
    if (!badLink.ok) {
      expect(badLink.errors.privateAreaUrl).toMatch(/http/);
    }

    const goodLink = validateApplication(
      draft({ privateAreaUrl: "https://private-area.example.com/u/synthetic" }),
    );
    expect(goodLink.ok).toBe(true);
    if (goodLink.ok) {
      expect(goodLink.value.privateAreaUrl).toBe("https://private-area.example.com/u/synthetic");
    }
  });
});
