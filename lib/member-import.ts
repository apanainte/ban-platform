// Read, check and write a members-list CSV (R23). The read functions stay
// pure. writeImportPlan calls import_member once per person.

import type { SupabaseClient } from "@supabase/supabase-js";
import { isBanEmail, maxNameLength, normaliseEmail, normaliseWhatsApp } from "./application.ts";
import { isActiveMember } from "./membership.ts";

const requiredHeaders = [
  "BAN email",
  "E-Mail",
  "Surname",
  "First names",
  "Phone number",
  "Country",
  "Membership Start Date",
  "Date of End of Membership",
  "Membership status",
  "Bestalumni alias",
] as const;

const reasonOrder = [
  "no member number",
  "member number twice in the file",
  "no name",
  "name too long",
  "BAN email is not an address",
  "E-Mail is not an address",
  "another domain under BAN email",
  "@bestalumni.net address under E-Mail",
  "no usable email",
  "same email twice in the file",
  "start date missing or unreadable",
  "end date missing or unreadable",
  "unknown status",
  "Suspended with an end date in the future",
] as const;

const phoneWarning = "phone not understood";
const aliasWarning = "alias is not a @bestalumni.net address";
const excludedNote = "Excluded by the general assembly";

// English country names, matched after trimming, in any case. The code is
// digits without a plus. Used only when a phone has no + or 00 of its own.
const callingCodes: Readonly<Record<string, string>> = {
  albania: "355",
  andorra: "376",
  australia: "61",
  austria: "43",
  belarus: "375",
  belgium: "32",
  "bosnia and herzegovina": "387",
  brazil: "55",
  bulgaria: "359",
  canada: "1",
  croatia: "385",
  cyprus: "357",
  czechia: "420",
  "czech republic": "420",
  denmark: "45",
  estonia: "372",
  finland: "358",
  france: "33",
  germany: "49",
  greece: "30",
  "holy see": "39",
  hungary: "36",
  iceland: "354",
  ireland: "353",
  israel: "972",
  italy: "39",
  kosovo: "383",
  latvia: "371",
  liechtenstein: "423",
  lithuania: "370",
  luxembourg: "352",
  malta: "356",
  moldova: "373",
  monaco: "377",
  montenegro: "382",
  netherlands: "31",
  "north macedonia": "389",
  norway: "47",
  poland: "48",
  portugal: "351",
  "republic of moldova": "373",
  "republic of north macedonia": "389",
  romania: "40",
  russia: "7",
  "russian federation": "7",
  "san marino": "378",
  serbia: "381",
  slovakia: "421",
  slovenia: "386",
  spain: "34",
  sweden: "46",
  switzerland: "41",
  "the netherlands": "31",
  turkey: "90",
  uk: "44",
  ukraine: "380",
  "united kingdom": "44",
  "united states": "1",
  "united states of america": "1",
  "vatican city": "39",
  vatican: "39",
};

export type ImportEmail = {
  address: string;
  kind: "personal" | "ban";
  isPrimary: boolean;
};

export type ImportPerson = {
  line: number;
  memberNumber: number;
  firstName: string;
  surname: string;
  whatsappNumber: string | null;
  emails: ImportEmail[];
  status: "member" | "suspended" | "cancelled";
  startedAt: Date;
  endsAt: Date;
  note: string | null;
};

export type ImportPlan = {
  people: ImportPerson[];
  notImported: { line: number; reasons: string[] }[];
  warnings: { line: number; warning: string }[];
  emptyRows: number;
};

type RowDraft = {
  line: number;
  memberNumber: number | null;
  firstName: string;
  surname: string;
  whatsappNumber: string | null;
  emails: ImportEmail[];
  emailKeys: string[];
  status: ImportPerson["status"] | null;
  startedAt: Date | null;
  endsAt: Date | null;
  note: string | null;
  reasons: Set<string>;
  warnings: string[];
};

export function parseCsv(text: string): string[][] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const endField = () => {
    row.push(field);
    field = "";
  };
  const endRow = () => {
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      endField();
    } else if (char === "\r" || char === "\n") {
      endField();
      endRow();
      if (char === "\r" && source[i + 1] === "\n") {
        i += 1;
      }
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    endField();
    endRow();
  }

  return rows;
}

export function readMembersList(
  rows: string[][],
  today: Date,
): ImportPlan | { missingHeaders: string[] } {
  const header = rows[0];
  if (!header) {
    return { missingHeaders: [...requiredHeaders] };
  }

  const headerIndex = new Map<string, number>();
  header.forEach((cell, index) => {
    const name = cell.trim();
    if (name.length > 0 && !headerIndex.has(name)) {
      headerIndex.set(name, index);
    }
  });

  const missingHeaders = requiredHeaders.filter((name) => !headerIndex.has(name));
  if (missingHeaders.length > 0) {
    return { missingHeaders };
  }

  const column = (name: (typeof requiredHeaders)[number]) => headerIndex.get(name) ?? 0;
  const drafts: RowDraft[] = [];
  let emptyRows = 0;

  for (let index = 1; index < rows.length; index += 1) {
    const cells = rows[index] ?? [];
    if (cells.every((cell) => cell.trim() === "")) {
      emptyRows += 1;
      continue;
    }

    const at = (name: (typeof requiredHeaders)[number]) => (cells[column(name)] ?? "").trim();
    drafts.push(readRow(index + 1, (cells[0] ?? "").trim(), at, today));
  }

  flagDuplicates(drafts);

  const people: ImportPerson[] = [];
  const notImported: ImportPlan["notImported"] = [];
  const warnings: ImportPlan["warnings"] = [];

  for (const draft of drafts) {
    for (const warning of draft.warnings) {
      warnings.push({ line: draft.line, warning });
    }
    if (
      draft.reasons.size === 0 &&
      draft.memberNumber !== null &&
      draft.status !== null &&
      draft.startedAt !== null &&
      draft.endsAt !== null
    ) {
      people.push({
        line: draft.line,
        memberNumber: draft.memberNumber,
        firstName: draft.firstName,
        surname: draft.surname,
        whatsappNumber: draft.whatsappNumber,
        emails: draft.emails,
        status: draft.status,
        startedAt: draft.startedAt,
        endsAt: draft.endsAt,
        note: draft.note,
      });
    } else {
      notImported.push({
        line: draft.line,
        reasons: reasonOrder.filter((reason) => draft.reasons.has(reason)),
      });
    }
  }

  return { people, notImported, warnings, emptyRows };
}

export function formatImportReport(plan: ImportPlan, today: Date): string {
  let active = 0;
  let expired = 0;
  let suspended = 0;
  let cancelled = 0;
  for (const person of plan.people) {
    if (person.status === "suspended") {
      suspended += 1;
    } else if (person.status === "cancelled") {
      cancelled += 1;
    } else if (isActiveMember(person.status, person.endsAt, today)) {
      active += 1;
    } else {
      expired += 1;
    }
  }

  const warnedLines = new Set(plan.warnings.map((warning) => warning.line));
  const withWarning = plan.people.filter((person) => warnedLines.has(person.line)).length;
  const rowsRead = plan.people.length + plan.notImported.length + plan.emptyRows;
  const lines = [
    `Rows read: ${rowsRead}`,
    `Empty rows: ${plan.emptyRows}`,
    `To import: ${plan.people.length}`,
    `Active: ${active}`,
    `Expired: ${expired}`,
    `Suspended: ${suspended}`,
    `Cancelled: ${cancelled}`,
    `With a warning: ${withWarning}`,
    `Not imported: ${plan.notImported.length}`,
    "",
    "Not imported:",
    ...plan.notImported.map((row) => `row ${row.line}: ${row.reasons.join("; ")}`),
    "",
    "Warnings:",
    ...plan.warnings.map((row) => `row ${row.line}: ${row.warning}`),
    "",
  ];
  return lines.join("\n");
}

export type ImportWriteResult = {
  created: number[];
  alreadyThere: number[];
  numberTaken: number[];
};

// True only for the local stack. A hosted project, including one whose host
// merely starts with localhost, is refused.
export function isLocalSupabaseUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return false;
  }
  return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
}

export async function writeImportPlan(
  supabase: SupabaseClient,
  plan: ImportPlan,
): Promise<ImportWriteResult> {
  const created: number[] = [];
  const alreadyThere: number[] = [];
  const numberTaken: number[] = [];

  for (const person of plan.people) {
    const { data, error } = await supabase.rpc("import_member", {
      p_member_number: person.memberNumber,
      p_first_name: person.firstName,
      p_surname: person.surname,
      p_whatsapp_number: person.whatsappNumber,
      p_emails: person.emails.map((email) => ({
        address: email.address,
        kind: email.kind,
        is_primary: email.isPrimary,
      })),
      p_status: person.status,
      p_started_at: person.startedAt.toISOString(),
      p_ends_at: person.endsAt.toISOString(),
      p_note: person.note,
    });

    if (error) {
      const code = error.code ? error.code : "unknown";
      throw new Error(`import failed on row ${person.line} (${code})`);
    }
    if (data === "created") {
      created.push(person.line);
    } else if (data === "already_there") {
      alreadyThere.push(person.line);
    } else if (data === "number_taken") {
      numberTaken.push(person.line);
    } else {
      throw new Error(`import failed on row ${person.line} (unexpected)`);
    }
  }

  return { created, alreadyThere, numberTaken };
}

export function formatWriteReport(result: ImportWriteResult): string {
  const lines = [
    `Created: ${result.created.length}`,
    `Already there: ${result.alreadyThere.length}`,
    `Member number already in the database: ${result.numberTaken.length}`,
    ...result.alreadyThere.map((line) => `row ${line}: already there`),
    ...result.numberTaken.map((line) => `row ${line}: member number already in the database`),
    "",
  ];
  return lines.join("\n");
}

function readRow(
  line: number,
  memberRaw: string,
  at: (name: (typeof requiredHeaders)[number]) => string,
  today: Date,
): RowDraft {
  const reasons = new Set<string>();
  const warnings: string[] = [];
  const emails: ImportEmail[] = [];
  const emailKeys: string[] = [];

  const memberNumber = /^[1-9]\d*$/.test(memberRaw) ? Number(memberRaw) : null;
  if (memberNumber === null || !Number.isSafeInteger(memberNumber)) {
    reasons.add("no member number");
  }

  // Both parts as written (R26). A row with a surname only keeps it as
  // the first name, since a first name is required.
  const givenNames = at("First names").trim().replace(/\s+/g, " ");
  const familyName = at("Surname").trim().replace(/\s+/g, " ");
  const firstName = givenNames || familyName;
  const surname = givenNames ? familyName : "";
  if (firstName.length === 0) {
    reasons.add("no name");
  }
  // The database refuses a longer part, so the dry run says so first.
  if (firstName.length > maxNameLength || surname.length > maxNameLength) {
    reasons.add("name too long");
  }

  const ban = classifyEmail(at("BAN email"));
  if (ban.kind === "invalid") {
    reasons.add("BAN email is not an address");
  } else if (ban.kind === "address") {
    emailKeys.push(ban.address);
    if (isBanEmail(ban.address)) {
      emails.push({ address: ban.address, kind: "ban", isPrimary: false });
    } else {
      reasons.add("another domain under BAN email");
    }
  }

  const personal = classifyEmail(at("E-Mail"));
  if (personal.kind === "invalid") {
    reasons.add("E-Mail is not an address");
  } else if (personal.kind === "address") {
    emailKeys.push(personal.address);
    if (isBanEmail(personal.address)) {
      reasons.add("@bestalumni.net address under E-Mail");
    } else {
      emails.push({ address: personal.address, kind: "personal", isPrimary: false });
    }
  }

  let aliasNeedsWarning = false;
  const alias = classifyEmail(at("Bestalumni alias"));
  if (alias.kind === "address") {
    emailKeys.push(alias.address);
    const sameAsBan = ban.kind === "address" && alias.address === ban.address;
    if (isBanEmail(alias.address) && !sameAsBan) {
      emails.push({ address: alias.address, kind: "ban", isPrimary: false });
    } else if (!isBanEmail(alias.address)) {
      aliasNeedsWarning = true;
    }
  } else if (alias.kind === "invalid") {
    aliasNeedsWarning = true;
  }

  if (emails.length === 0) {
    reasons.add("no usable email");
  } else {
    const primary = emails.find((email) => email.kind === "personal") ?? emails[0];
    if (primary) {
      primary.isPrimary = true;
    }
  }

  const phone = readPhone(at("Phone number"), at("Country"));
  if (phone.warning) {
    warnings.push(phoneWarning);
  }
  if (aliasNeedsWarning) {
    warnings.push(aliasWarning);
  }

  const startedAt = parseDayFirst(at("Membership Start Date"));
  const endsAt = parseDayFirst(at("Date of End of Membership"));
  if (!startedAt) {
    reasons.add("start date missing or unreadable");
  }
  if (!endsAt) {
    reasons.add("end date missing or unreadable");
  }

  const rawStatus = at("Membership status");
  const mapped = mapStatus(rawStatus);
  if (!mapped) {
    reasons.add("unknown status");
  } else if (
    rawStatus === "Suspended" &&
    endsAt !== null &&
    endsAt.getTime() > today.getTime()
  ) {
    reasons.add("Suspended with an end date in the future");
  }

  return {
    line,
    memberNumber: memberNumber !== null && Number.isSafeInteger(memberNumber) ? memberNumber : null,
    firstName,
    surname,
    whatsappNumber: phone.number,
    emails,
    emailKeys,
    status: mapped?.status ?? null,
    startedAt,
    endsAt,
    note: mapped?.note ?? null,
    reasons,
    warnings,
  };
}

function classifyEmail(
  raw: string,
): { kind: "blank" } | { kind: "invalid" } | { kind: "address"; address: string } {
  if (raw.length === 0 || raw.toLowerCase() === "not available") {
    return { kind: "blank" };
  }
  const address = normaliseEmail(raw);
  if (!address) {
    return { kind: "invalid" };
  }
  return { kind: "address", address };
}

function readPhone(
  raw: string,
  country: string,
): { number: string | null; warning: boolean } {
  if (raw.length === 0) {
    return { number: null, warning: false };
  }

  const direct = normaliseWhatsApp(raw);
  if (direct) {
    return { number: direct, warning: false };
  }

  const digits = raw.replace(/[\s()[\].,\-]/g, "");
  const code = callingCodes[country.toLowerCase()];
  if (/^\d+$/.test(digits) && code && digits.startsWith(code)) {
    const withPlus = normaliseWhatsApp(`+${digits}`);
    if (withPlus) {
      return { number: withPlus, warning: false };
    }
  }

  return { number: null, warning: true };
}

function parseDayFirst(raw: string): Date | null {
  const match = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(raw);
  if (!match) {
    return null;
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) {
    return null;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function mapStatus(
  raw: string,
): { status: ImportPerson["status"]; note: string | null } | null {
  if (raw === "Active" || raw === "Active (membership fees due)" || raw === "Suspended") {
    return { status: "member", note: null };
  }
  if (raw === "Excluded") {
    return { status: "suspended", note: excludedNote };
  }
  if (raw === "Resigned") {
    return { status: "cancelled", note: null };
  }
  return null;
}

function flagDuplicates(drafts: RowDraft[]): void {
  const numberLines = new Map<number, number[]>();
  const emailLines = new Map<string, number[]>();

  for (const draft of drafts) {
    if (draft.memberNumber !== null) {
      const lines = numberLines.get(draft.memberNumber) ?? [];
      lines.push(draft.line);
      numberLines.set(draft.memberNumber, lines);
    }
    for (const email of new Set(draft.emailKeys)) {
      const lines = emailLines.get(email) ?? [];
      lines.push(draft.line);
      emailLines.set(email, lines);
    }
  }

  for (const draft of drafts) {
    if (draft.memberNumber !== null && (numberLines.get(draft.memberNumber)?.length ?? 0) > 1) {
      draft.reasons.add("member number twice in the file");
    }
    if (draft.emailKeys.some((email) => (emailLines.get(email)?.length ?? 0) > 1)) {
      draft.reasons.add("same email twice in the file");
    }
  }
}
