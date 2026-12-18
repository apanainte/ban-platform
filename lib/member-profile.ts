import {
  cleanName,
  nameError,
  normaliseLinkedIn,
  normalisePrivateArea,
  normaliseWhatsApp,
  parseLocalGroups,
} from "./application";
import {
  validateLocationBirthday,
  type LocationBirthday,
  type LocationBirthdayDraft,
} from "./location-birthday";

// Rules for My Account (R32, which replaced the profile of R10). The
// database checks them again in member_update_profile and member_remove_email.

export type ProfileDraft = LocationBirthdayDraft & {
  linkedinUrl: string;
  privateAreaUrl: string;
  firstName: string;
  surname: string;
  whatsapp: string;
  localGroups: string;
};

export type ProfileProblem =
  | "name"
  | "whatsapp"
  | "groups"
  | "group_list"
  | "place"
  | "linkedin"
  | "private_area";

export type ValidProfile = LocationBirthday & {
  linkedinUrl: string | null;
  privateAreaUrl: string | null;
  firstName: string;
  surname: string;
  whatsapp: string;
  localGroupNames: string[];
};

export function validateProfile(
  draft: ProfileDraft,
  bestAlumnus: boolean,
): { ok: true; value: ValidProfile } | { ok: false; problem: ProfileProblem } {
  const firstName = cleanName(draft.firstName);
  const surname = cleanName(draft.surname);
  if (nameError(firstName, "first name") || nameError(surname, "surname")) {
    return { ok: false, problem: "name" };
  }
  const whatsapp = normaliseWhatsApp(draft.whatsapp);
  if (!whatsapp) {
    return { ok: false, problem: "whatsapp" };
  }
  const localGroupNames = parseLocalGroups(draft.localGroups);
  if (!localGroupNames) {
    return { ok: false, problem: "group_list" };
  }
  if (bestAlumnus && localGroupNames.length === 0) {
    return { ok: false, problem: "groups" };
  }
  const place = validateLocationBirthday(draft);
  if (!place.ok) {
    return { ok: false, problem: "place" };
  }
  const linkedinUrl = normaliseLinkedIn(draft.linkedinUrl);
  if (linkedinUrl === undefined) {
    return { ok: false, problem: "linkedin" };
  }
  const privateAreaUrl = normalisePrivateArea(draft.privateAreaUrl);
  if (privateAreaUrl === undefined) {
    return { ok: false, problem: "private_area" };
  }
  return {
    ok: true,
    value: { firstName, surname, whatsapp, localGroupNames, ...place.value, linkedinUrl, privateAreaUrl },
  };
}

export type MemberEmail = {
  id: string;
  address: string;
  isPrimary: boolean;
};

export type EmailRemoval = "ok" | "not_found" | "last" | "signed_in";

// A member keeps at least one email, and the session they are using stays.
export function emailRemoval(
  emails: readonly MemberEmail[],
  emailId: string,
  signedInAddress: string,
): EmailRemoval {
  const target = emails.find((email) => email.id === emailId);
  if (!target) {
    return "not_found";
  }
  if (emails.length < 2) {
    return "last";
  }
  if (target.address === signedInAddress.trim().toLowerCase()) {
    return "signed_in";
  }
  return "ok";
}
