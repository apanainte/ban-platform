// Current location and birthday (R27). The database checks the same rules
// again in valid_location_and_birthday.

export const maxPlaceLength = 100;

export const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

// 29 February counts: no year is stored, so any birthday must fit.
const daysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export type LocationBirthdayDraft = {
  city: string;
  country: string;
  birthDay: string;
  birthMonth: string;
};

export type LocationBirthday = {
  city: string;
  country: string;
  birthDay: number;
  birthMonth: number;
};

export type LocationBirthdayErrors = Partial<Record<"city" | "country" | "birthday", string>>;

export function validateLocationBirthday(
  draft: LocationBirthdayDraft,
): { ok: true; value: LocationBirthday } | { ok: false; errors: LocationBirthdayErrors } {
  const errors: LocationBirthdayErrors = {};
  const city = tidy(draft.city);
  const country = tidy(draft.country);
  if (city.length === 0 || city.length > maxPlaceLength) {
    errors.city = city.length === 0 ? "Enter the city you live in." : "Use a shorter city name.";
  }
  if (country.length === 0 || country.length > maxPlaceLength) {
    errors.country =
      country.length === 0 ? "Enter the country you live in." : "Use a shorter country name.";
  }

  const birthDay = wholeNumber(draft.birthDay);
  const birthMonth = wholeNumber(draft.birthMonth);
  const validBirthday =
    birthMonth !== null &&
    birthMonth >= 1 &&
    birthMonth <= 12 &&
    birthDay !== null &&
    birthDay >= 1 &&
    birthDay <= daysInMonth[birthMonth - 1];
  if (!validBirthday) {
    errors.birthday = "Enter the day and month of your birthday.";
  }

  if (errors.city || errors.country || !validBirthday) {
    return { ok: false, errors };
  }
  return { ok: true, value: { city, country, birthDay, birthMonth } };
}

export function formatBirthday(day: number | null, month: number | null): string {
  if (!day || !month || month < 1 || month > 12) {
    return "not given";
  }
  return `${day} ${monthNames[month - 1]}`;
}

export function formatLocation(city: string | null, country: string | null): string {
  const parts = [city, country].filter((part): part is string => Boolean(part?.trim()));
  return parts.length > 0 ? parts.join(", ") : "not given";
}

function tidy(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function wholeNumber(value: string): number | null {
  return /^\d{1,2}$/.test(value.trim()) ? Number(value.trim()) : null;
}
