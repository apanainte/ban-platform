// Rules for the public application form (R1). The database checks the same
// shape again in submit_application.

import { validateLocationBirthday, type LocationBirthday } from "./location-birthday";

const emailPattern = /^[^@\s]+@[^@\s]+$/;
const linkedInPattern = /^https:\/\/(www\.)?linkedin\.com\/in\/[^/\s]+\/?$/;
const e164Pattern = /^\+[1-9]\d{7,14}$/;
const privateAreaPattern = /^https?:\/\/\S+$/;

export const applicationFields = [
  "firstName",
  "surname",
  "city",
  "country",
  "birthday",
  "email",
  "whatsapp",
  "bestAlumnus",
  "connectionNote",
  "localGroups",
  "linkedinUrl",
  "privateAreaUrl",
  "comments",
  "consent",
  "agreement",
] as const;

export type ApplicationField = (typeof applicationFields)[number];

export type ApplicationErrors = Partial<Record<ApplicationField | "form", string>>;

export type ApplicationDraft = {
  firstName: string;
  surname: string;
  city: string;
  country: string;
  birthDay: string;
  birthMonth: string;
  email: string;
  whatsapp: string;
  bestAlumnus: "yes" | "no" | "";
  connectionNote: string;
  localGroups: string;
  linkedinUrl: string;
  privateAreaUrl: string;
  comments: string;
  consent: boolean;
  agreement: boolean;
};

export type ValidApplication = LocationBirthday & {
  firstName: string;
  surname: string;
  email: string;
  whatsapp: string;
  bestAlumnus: boolean;
  connectionNote: string | null;
  localGroupNames: string[];
  linkedinUrl: string | null;
  privateAreaUrl: string | null;
  comments: string | null;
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

export const maxLocalGroups = 10;

export const localGroupsHint =
  "Type the group, or several separated by commas, for example: Bucharest, Athens, Lisbon.";
const maxLocalGroupLength = 80;

// Local BEST groups are typed, as one name or a list: "Bucharest, Athens, Lisbon".
// Commas, semicolons and new lines separate them. The database matches each
// name to a known group or one of its other spellings, case aside, and adds
// a name it does not know. Returns null when a name is too long or there are
// too many.
export function parseLocalGroups(input: string): string[] | null {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const part of input.split(/[,;\n]/)) {
    const name = part.trim().replace(/\s+/g, " ");
    if (name.length === 0) {
      continue;
    }
    if (name.length > maxLocalGroupLength) {
      return null;
    }
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(name);
    }
  }
  return names.length > maxLocalGroups ? null : names;
}

export function isBanEmail(email: string): boolean {
  return email.endsWith("@bestalumni.net");
}

export const personalEmailError = "Please use your personal email address.";

// Optional: empty is null, a wrong address is undefined.
export function normaliseLinkedIn(input: string): string | null | undefined {
  const value = input.trim();
  if (value.length === 0) {
    return null;
  }
  if (!linkedInPattern.test(value)) {
    return undefined;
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

export const maxNameLength = 100;

// One part of a name (R26): trimmed, inner spaces collapsed.
export function cleanName(input: string): string {
  return input.trim().replace(/\s+/g, " ");
}

export function nameError(value: string, label: "first name" | "surname"): string | undefined {
  if (value.length === 0) {
    return `Enter your ${label}.`;
  }
  if (value.length > maxNameLength) {
    return `Use a shorter ${label}.`;
  }
  return undefined;
}

export function validateApplication(
  draft: ApplicationDraft,
): { ok: true; value: ValidApplication } | { ok: false; errors: ApplicationErrors } {
  const errors: ApplicationErrors = {};

  const firstName = cleanName(draft.firstName);
  const firstNameError = nameError(firstName, "first name");
  if (firstNameError) {
    errors.firstName = firstNameError;
  }

  const surname = cleanName(draft.surname);
  const surnameError = nameError(surname, "surname");
  if (surnameError) {
    errors.surname = surnameError;
  }

  const place = validateLocationBirthday(draft);
  if (!place.ok) {
    Object.assign(errors, place.errors);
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

  const localGroupNames = parseLocalGroups(draft.localGroups);
  if (!localGroupNames) {
    errors.localGroups = `Write at most ${maxLocalGroups} local groups, separated by commas.`;
  } else if (draft.bestAlumnus === "yes" && localGroupNames.length === 0) {
    errors.localGroups = "Write at least one local BEST group.";
  }

  const linkedinUrl = normaliseLinkedIn(draft.linkedinUrl);
  if (linkedinUrl === undefined) {
    errors.linkedinUrl = "Enter a LinkedIn profile URL (linkedin.com/in/…).";
  }

  const privateAreaUrl = normalisePrivateArea(draft.privateAreaUrl);
  if (privateAreaUrl === undefined) {
    errors.privateAreaUrl = "Enter a link starting with http:// or https://.";
  }

  const comments = draft.comments.trim();
  if (comments.length > 2000) {
    errors.comments = "Use a shorter comment.";
  }

  if (!draft.consent) {
    errors.consent = "Consent is required.";
  }

  if (!draft.agreement) {
    errors.agreement = "Agree to the Statutes and the fee to apply.";
  }

  if (
    firstNameError ||
    surnameError ||
    !place.ok ||
    !email ||
    isBanEmail(email) ||
    !whatsapp ||
    (draft.bestAlumnus !== "yes" && draft.bestAlumnus !== "no") ||
    (draft.bestAlumnus === "no" && connectionNote.length === 0) ||
    connectionNote.length > 2000 ||
    !localGroupNames ||
    (draft.bestAlumnus === "yes" && localGroupNames.length === 0) ||
    linkedinUrl === undefined ||
    privateAreaUrl === undefined ||
    comments.length > 2000 ||
    !draft.consent ||
    !draft.agreement
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      firstName,
      surname,
      ...place.value,
      email,
      whatsapp,
      bestAlumnus: draft.bestAlumnus === "yes",
      connectionNote: connectionNote.length > 0 ? connectionNote : null,
      localGroupNames,
      linkedinUrl,
      privateAreaUrl,
      comments: comments.length > 0 ? comments : null,
    },
  };
}

export function draftFromForm(formData: FormData): ApplicationDraft {
  return {
    firstName: stringField(formData, "firstName"),
    surname: stringField(formData, "surname"),
    city: stringField(formData, "city"),
    country: stringField(formData, "country"),
    birthDay: stringField(formData, "birthDay"),
    birthMonth: stringField(formData, "birthMonth"),
    email: stringField(formData, "email"),
    whatsapp: stringField(formData, "whatsapp"),
    bestAlumnus: alumnusField(stringField(formData, "bestAlumnus")),
    connectionNote: stringField(formData, "connectionNote"),
    localGroups: stringField(formData, "localGroups"),
    linkedinUrl: stringField(formData, "linkedinUrl"),
    privateAreaUrl: stringField(formData, "privateAreaUrl"),
    comments: stringField(formData, "comments"),
    consent: formData.get("consent") === "yes",
    agreement: formData.get("agreement") === "yes",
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
