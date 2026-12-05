// Rules for the public application form (R1). The database checks the same
// shape again in submit_application.

const emailPattern = /^[^@\s]+@[^@\s]+$/;
const linkedInPattern = /^https:\/\/(www\.)?linkedin\.com\/in\/[^/\s]+\/?$/;
const e164Pattern = /^\+[1-9]\d{7,14}$/;
const privateAreaPattern = /^https?:\/\/\S+$/;

export const applicationFields = [
  "fullName",
  "email",
  "whatsapp",
  "bestAlumnus",
  "connectionNote",
  "localGroupIds",
  "linkedinUrl",
  "privateAreaUrl",
  "consent",
] as const;

export type ApplicationField = (typeof applicationFields)[number];

export type ApplicationErrors = Partial<Record<ApplicationField | "form", string>>;

export type ApplicationDraft = {
  fullName: string;
  email: string;
  whatsapp: string;
  bestAlumnus: "yes" | "no" | "";
  connectionNote: string;
  localGroupIds: string[];
  linkedinUrl: string;
  privateAreaUrl: string;
  consent: boolean;
};

export type ValidApplication = {
  fullName: string;
  email: string;
  whatsapp: string;
  bestAlumnus: boolean;
  connectionNote: string | null;
  localGroupIds: string[];
  linkedinUrl: string;
  privateAreaUrl: string | null;
};

// A country code is required. Numbers without + or 00 are rejected, because
// guessing a country would store the wrong E.164 value.
export function normaliseWhatsApp(input: string): string | null {
  const compact = input.trim().replace(/[\s().-]/g, "");
  if (compact.length === 0) {
    return null;
  }

  const withPlus = compact.startsWith("00") ? `+${compact.slice(2)}` : compact;
  if (!e164Pattern.test(withPlus)) {
    return null;
  }

  return withPlus;
}

export function normaliseEmail(input: string): string | null {
  const value = input.trim().toLowerCase();
  if (!emailPattern.test(value)) {
    return null;
  }
  return value;
}

export function isBanEmail(email: string): boolean {
  return email.endsWith("@bestalumni.net");
}

export const personalEmailError = "Please use your personal email address.";

export function normaliseLinkedIn(input: string): string | null {
  const value = input.trim();
  if (!linkedInPattern.test(value)) {
    return null;
  }
  return value;
}

export function normalisePrivateArea(input: string): string | null | undefined {
  const value = input.trim();
  if (value.length === 0) {
    return null;
  }
  if (!privateAreaPattern.test(value)) {
    return undefined;
  }
  return value;
}

export function validateApplication(
  draft: ApplicationDraft,
): { ok: true; value: ValidApplication } | { ok: false; errors: ApplicationErrors } {
  const errors: ApplicationErrors = {};

  const fullName = draft.fullName.trim();
  if (fullName.length === 0) {
    errors.fullName = "Enter your full name.";
  } else if (fullName.length > 200) {
    errors.fullName = "Use a shorter name.";
  }

  const email = normaliseEmail(draft.email);
  if (!email) {
    errors.email = "Enter a valid email address.";
  } else if (isBanEmail(email)) {
    errors.email = personalEmailError;
  }

  const whatsapp = normaliseWhatsApp(draft.whatsapp);
  if (!whatsapp) {
    errors.whatsapp =
      "Enter a WhatsApp number with the country code, for example +34 600 000 001.";
  }

  if (draft.bestAlumnus !== "yes" && draft.bestAlumnus !== "no") {
    errors.bestAlumnus = "Say whether you are a BEST alumnus.";
  }

  const connectionNote = draft.connectionNote.trim();
  if (draft.bestAlumnus === "no" && connectionNote.length === 0) {
    errors.connectionNote = "Say how you are connected to BEST or BAN.";
  } else if (connectionNote.length > 2000) {
    errors.connectionNote = "Use a shorter answer.";
  }

  const localGroupIds = [...new Set(draft.localGroupIds.filter((id) => id.length > 0))];
  if (draft.bestAlumnus === "yes" && localGroupIds.length === 0) {
    errors.localGroupIds = "Choose at least one local BEST group.";
  }

  const linkedinUrl = normaliseLinkedIn(draft.linkedinUrl);
  if (!linkedinUrl) {
    errors.linkedinUrl = "Enter a LinkedIn profile URL (linkedin.com/in/…).";
  }

  const privateAreaUrl = normalisePrivateArea(draft.privateAreaUrl);
  if (privateAreaUrl === undefined) {
    errors.privateAreaUrl = "Enter a link starting with http:// or https://.";
  }

  if (!draft.consent) {
    errors.consent = "Consent is required.";
  }

  if (
    !fullName ||
    fullName.length > 200 ||
    !email ||
    isBanEmail(email) ||
    !whatsapp ||
    (draft.bestAlumnus !== "yes" && draft.bestAlumnus !== "no") ||
    (draft.bestAlumnus === "no" && connectionNote.length === 0) ||
    connectionNote.length > 2000 ||
    (draft.bestAlumnus === "yes" && localGroupIds.length === 0) ||
    !linkedinUrl ||
    privateAreaUrl === undefined ||
    !draft.consent
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      fullName,
      email,
      whatsapp,
      bestAlumnus: draft.bestAlumnus === "yes",
      connectionNote: draft.bestAlumnus === "yes" ? null : connectionNote,
      localGroupIds: draft.bestAlumnus === "yes" ? localGroupIds : localGroupIds,
      linkedinUrl,
      privateAreaUrl,
    },
  };
}

export function draftFromForm(formData: FormData): ApplicationDraft {
  return {
    fullName: stringField(formData, "fullName"),
    email: stringField(formData, "email"),
    whatsapp: stringField(formData, "whatsapp"),
    bestAlumnus: alumnusField(stringField(formData, "bestAlumnus")),
    connectionNote: stringField(formData, "connectionNote"),
    localGroupIds: formData.getAll("localGroupIds").map((value) => String(value)),
    linkedinUrl: stringField(formData, "linkedinUrl"),
    privateAreaUrl: stringField(formData, "privateAreaUrl"),
    consent: formData.get("consent") === "yes",
  };
}

function stringField(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function alumnusField(value: string): ApplicationDraft["bestAlumnus"] {
  if (value === "yes" || value === "no") {
    return value;
  }
  return "";
}
