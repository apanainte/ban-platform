import { describe, expect, it } from "vitest";
import {
  personalEmailError,
  validateApplication,
  normaliseWhatsApp,
  type ApplicationDraft,
} from "./application";

const groups = ["10000000-0000-4000-8000-0000000000aa"];

function draft(overrides: Partial<ApplicationDraft> = {}): ApplicationDraft {
  return {
    fullName: "Synthetic Applicant",
    email: "Synthetic.Applicant@example.com",
    whatsapp: "+34 600 000 099",
    bestAlumnus: "yes",
    connectionNote: "",
    localGroupIds: groups,
    linkedinUrl: "https://www.linkedin.com/in/synthetic-applicant",
    privateAreaUrl: "",
    consent: true,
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
    expect(result.value.localGroupIds).toEqual(groups);
  });

  it("still accepts someone who is not a BEST alumnus, with the connection answer", () => {
    const result = validateApplication(
      draft({
        bestAlumnus: "no",
        connectionNote: " I helped at a local project week. ",
        localGroupIds: [],
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.bestAlumnus).toBe(false);
    expect(result.value.connectionNote).toBe("I helped at a local project week.");
    expect(result.value.localGroupIds).toEqual([]);
  });

  it("requires the connection answer only when the person is not an alumnus", () => {
    const missing = validateApplication(
      draft({ bestAlumnus: "no", connectionNote: "  ", localGroupIds: [] }),
    );
    expect(missing.ok).toBe(false);
    if (missing.ok) {
      return;
    }
    expect(missing.errors.connectionNote).toMatch(/connected/i);
  });

  it("requires a local group only for an alumnus", () => {
    const missing = validateApplication(draft({ localGroupIds: [] }));
    expect(missing.ok).toBe(false);
    if (missing.ok) {
      return;
    }
    expect(missing.errors.localGroupIds).toMatch(/local BEST group/i);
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
