import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { isActiveMember } from "./membership";
import {
  formatImportReport,
  formatWriteReport,
  isLocalSupabaseUrl,
  parseCsv,
  readMembersList,
  writeImportPlan,
  type ImportPerson,
  type ImportPlan,
} from "./member-import";

const today = new Date(Date.UTC(2026, 11, 9));
const samplePath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../samples/members-list-synthetic.csv",
);

const header = [
  "F",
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
].join(",");

function planOf(text: string, asOf = today): ImportPlan {
  const result = readMembersList(parseCsv(text), asOf);
  if ("missingHeaders" in result) {
    throw new Error(`missing headers: ${result.missingHeaders.join(", ")}`);
  }
  return result;
}

function lineOf(rows: string[][], memberNumber: string): number {
  const index = rows.findIndex((row, rowIndex) => rowIndex > 0 && row[0]?.trim() === memberNumber);
  if (index < 0) {
    throw new Error(`no row for member ${memberNumber}`);
  }
  return index + 1;
}

function person(plan: ImportPlan, memberNumber: number): ImportPerson {
  const found = plan.people.find((item) => item.memberNumber === memberNumber);
  if (!found) {
    throw new Error(`member ${memberNumber} was not imported`);
  }
  return found;
}

function reasonsFor(plan: ImportPlan, line: number): string[] {
  const found = plan.notImported.find((item) => item.line === line);
  if (!found) {
    throw new Error(`line ${line} was imported`);
  }
  return found.reasons;
}

describe("parseCsv", () => {
  it("reads quotes, doubled quotes, a break inside quotes, CRLF and a BOM", () => {
    const text = '\uFEFF"a,b","say ""hi""","line\nbreak"\r\nsecond,row\r\n';
    expect(parseCsv(text)).toEqual([
      ["a,b", 'say "hi"', "line\nbreak"],
      ["second", "row"],
    ]);
  });

  it("does not add a row for a trailing newline", () => {
    expect(parseCsv("a,b\n")).toEqual([["a", "b"]]);
    expect(parseCsv("a,b\r\n")).toEqual([["a", "b"]]);
  });
});

describe("readMembersList", () => {
  it("reports every missing required header, in header order", () => {
    const result = readMembersList(
      parseCsv("F,BAN email,E-Mail,Surname,First names,Country,Membership Start Date,Date of End of Membership,Membership status\n"),
      today,
    );
    expect(result).toEqual({ missingHeaders: ["Phone number", "Bestalumni alias"] });
  });

  it("reads the synthetic sample for 9 December 2026", () => {
    const text = readFileSync(samplePath, "utf8");
    const rows = parseCsv(text);
    const plan = planOf(text);

    expect(rows).toHaveLength(27);
    expect(plan.emptyRows).toBe(0);
    expect(plan.people.map((item) => item.memberNumber)).toEqual([
      901, 902, 903, 904, 905, 907, 908, 909, 911, 912, 923, 924, 926,
    ]);

    const active = plan.people
      .filter((item) => isActiveMember(item.status, item.endsAt, today))
      .map((item) => item.memberNumber);
    expect(active).toEqual([901, 902, 904, 909, 911, 912, 923, 924, 926]);
    expect(
      plan.people
        .filter((item) => item.status === "member" && !isActiveMember(item.status, item.endsAt, today))
        .map((item) => item.memberNumber),
    ).toEqual([903, 905]);

    expect(reasonsFor(plan, lineOf(rows, "906"))).toEqual([
      "Suspended with an end date in the future",
    ]);
    expect(reasonsFor(plan, lineOf(rows, "910"))).toEqual(["no usable email"]);
    expect(reasonsFor(plan, lineOf(rows, "913"))).toEqual(["start date missing or unreadable"]);
    expect(reasonsFor(plan, lineOf(rows, "914"))).toEqual(["end date missing or unreadable"]);
    expect(reasonsFor(plan, lineOf(rows, "915"))).toEqual(["unknown status"]);
    expect(reasonsFor(plan, lineOf(rows, "916"))).toEqual(["same email twice in the file"]);
    expect(reasonsFor(plan, lineOf(rows, "917"))).toEqual(["same email twice in the file"]);
    expect(reasonsFor(plan, lineOf(rows, "918"))).toEqual(["another domain under BAN email"]);
    const duplicated = rows
      .map((row, index) => ({ row, line: index + 1 }))
      .filter((item) => item.line > 1 && item.row[0]?.trim() === "920");
    expect(duplicated).toHaveLength(2);
    for (const item of duplicated) {
      expect(reasonsFor(plan, item.line)).toEqual(["member number twice in the file"]);
    }
    const noNumber = rows.findIndex((row, index) => index > 0 && row[0]?.trim() === "");
    expect(noNumber + 1).toBe(22);
    expect(reasonsFor(plan, 22)).toEqual(["no member number"]);
    expect(reasonsFor(plan, lineOf(rows, "922"))).toEqual([
      "@bestalumni.net address under E-Mail",
    ]);
    expect(reasonsFor(plan, lineOf(rows, "925"))).toEqual(["end date missing or unreadable"]);
    expect(plan.notImported).toHaveLength(13);

    expect(plan.warnings).toEqual([
      { line: lineOf(rows, "904"), warning: "phone not understood" },
      { line: lineOf(rows, "912"), warning: "alias is not a @bestalumni.net address" },
    ]);

    const imported902 = person(plan, 902);
    expect(imported902.whatsappNumber).toBe("+34600000002");
    expect(imported902.emails).toEqual([
      { address: "member.two@example.com", kind: "personal", isPrimary: true },
    ]);
    expect(imported902.startedAt.toISOString()).toBe("2019-01-28T00:00:00.000Z");

    const imported903 = person(plan, 903);
    expect(imported903.status).toBe("member");
    expect(imported903.endsAt.toISOString()).toBe("2024-10-22T00:00:00.000Z");
    expect(isActiveMember(imported903.status, imported903.endsAt, today)).toBe(false);
    expect(imported903.emails.find((email) => email.kind === "ban")?.address).toBe(
      "synthetic.member.03@bestalumni.net",
    );

    expect(person(plan, 907)).toMatchObject({
      status: "suspended",
      note: "Excluded by the general assembly",
    });
    expect(person(plan, 908)).toMatchObject({ status: "cancelled", note: null });
    expect(person(plan, 909).emails).toEqual([
      { address: "synthetic.member.09@bestalumni.net", kind: "ban", isPrimary: true },
    ]);

    const imported911 = person(plan, 911);
    expect(imported911.emails.filter((email) => email.kind === "ban")).toEqual([
      { address: "synthetic.member.11@bestalumni.net", kind: "ban", isPrimary: false },
      {
        address: "synthetic.member.eleven.alias@bestalumni.net",
        kind: "ban",
        isPrimary: false,
      },
    ]);
    expect(imported911.emails.find((email) => email.kind === "personal")?.isPrimary).toBe(true);

    const imported923 = person(plan, 923);
    expect(imported923).toMatchObject({ firstName: "test twenty-three", surname: "person" });
    expect(imported923.whatsappNumber).toBeNull();
    expect(plan.warnings.some((warning) => warning.line === imported923.line)).toBe(false);

    expect(person(plan, 904).whatsappNumber).toBeNull();
    expect(person(plan, 926).whatsappNumber).toBe("+34600000026");
  });

  it("keeps a row that has every failing check, and still warns", () => {
    const text = [
      header,
      ",not-an-email,person@bestalumni.net,,,34,Unknownland,nope,31/02/2030,Mystery,not-an-alias",
      "",
      "4,shared@bestalumni.net,one@example.com,One,One,+34600000004,Spain,01/01/2020,01/01/2030,Active,",
      "5,five@bestalumni.net,one@example.com,Two,Two,+34600000005,Spain,01/01/2020,01/01/2030,Active,shared@bestalumni.net",
      "8,eight@bestalumni.net,eight@example.com,Eight,Eight,+34600000008,Spain,09/12/2026,09/12/2026,Suspended,",
      "9,nine@bestalumni.net,nine@example.com,Nine,Nine,+34600000009,Spain,01/01/2020,10/12/2026,Suspended,",
      "10,ten@bestalumni.net,ten@example.com,Person,Ten  Name,447000000010,UK,01/01/2020,01/01/2030,Active,",
      "13,thirteen@bestalumni.net,not-an-email,Thirteen,Thirteen,+34600000013,Spain,01/01/2020,01/01/2030,Active,",
      "11,eleven@bestalumni.net,eleven@example.com,Eleven,Eleven,31600000011,The Netherlands,01.02.2020,01/01/2030,Active,",
      "12,twelve@bestalumni.net,twelve@example.com,Twelve,Twelve,420600000012,Czechia,01/01/2020,01/01/2030,Active,",
    ].join("\n");
    const asOf = new Date(Date.UTC(2026, 11, 9, 15, 0, 0));
    const plan = planOf(text, asOf);

    expect(plan.emptyRows).toBe(1);
    expect(reasonsFor(plan, 2)).toEqual([
      "no member number",
      "no name",
      "BAN email is not an address",
      "@bestalumni.net address under E-Mail",
      "no usable email",
      "start date missing or unreadable",
      "end date missing or unreadable",
      "unknown status",
    ]);
    expect(plan.warnings.filter((warning) => warning.line === 2)).toEqual([
      { line: 2, warning: "phone not understood" },
      { line: 2, warning: "alias is not a @bestalumni.net address" },
    ]);
    expect(reasonsFor(plan, 4)).toEqual(["same email twice in the file"]);
    expect(reasonsFor(plan, 5)).toEqual(["same email twice in the file"]);
    expect(person(plan, 8).status).toBe("member");
    expect(isActiveMember("member", person(plan, 8).endsAt, asOf)).toBe(false);
    expect(reasonsFor(plan, 7)).toEqual(["Suspended with an end date in the future"]);
    expect(reasonsFor(plan, 9)).toEqual(["E-Mail is not an address"]);
    expect(person(plan, 10)).toMatchObject({
      firstName: "Ten Name",
      surname: "Person",
      whatsappNumber: "+447000000010",
    });
    expect(person(plan, 11).whatsappNumber).toBe("+31600000011");
    expect(person(plan, 12).whatsappNumber).toBe("+420600000012");
  });
});

describe("names (R26)", () => {
  it("keeps a surname-only row with the surname as first name, and refuses a part over 100 characters", () => {
    const long = "L".repeat(101);
    const text = [
      header,
      "31,thirtyone@bestalumni.net,thirtyone@example.com,Onlysurname,,+34600000031,Spain,01/01/2020,01/01/2030,Active,",
      `32,thirtytwo@bestalumni.net,thirtytwo@example.com,Person,${long},+34600000032,Spain,01/01/2020,01/01/2030,Active,`,
      `33,thirtythree@bestalumni.net,thirtythree@example.com,${long},Synthetic,+34600000033,Spain,01/01/2020,01/01/2030,Active,`,
      `34,thirtyfour@bestalumni.net,thirtyfour@example.com,Person,${"L".repeat(100)},+34600000034,Spain,01/01/2020,01/01/2030,Active,`,
    ].join("\n");
    const plan = planOf(text);

    expect(person(plan, 31)).toMatchObject({ firstName: "Onlysurname", surname: "" });
    expect(reasonsFor(plan, 3)).toEqual(["name too long"]);
    expect(reasonsFor(plan, 4)).toEqual(["name too long"]);
    expect(person(plan, 34)).toMatchObject({ firstName: "L".repeat(100), surname: "Person" });
  });
});

describe("formatImportReport", () => {
  it("counts the sample and prints no personal data", () => {
    const text = readFileSync(samplePath, "utf8");
    const rows = parseCsv(text);
    const plan = planOf(text);
    const report = formatImportReport(plan, today);

    expect(report).toBe(
      [
        "Rows read: 26",
        "Empty rows: 0",
        "To import: 13",
        "Active: 9",
        "Expired: 2",
        "Suspended: 1",
        "Cancelled: 1",
        "With a warning: 2",
        "Not imported: 13",
        "",
        "Not imported:",
        `row ${lineOf(rows, "906")}: Suspended with an end date in the future`,
        `row ${lineOf(rows, "910")}: no usable email`,
        `row ${lineOf(rows, "913")}: start date missing or unreadable`,
        `row ${lineOf(rows, "914")}: end date missing or unreadable`,
        `row ${lineOf(rows, "915")}: unknown status`,
        `row ${lineOf(rows, "916")}: same email twice in the file`,
        `row ${lineOf(rows, "917")}: same email twice in the file`,
        `row ${lineOf(rows, "918")}: another domain under BAN email`,
        "row 20: member number twice in the file",
        "row 21: member number twice in the file",
        "row 22: no member number",
        `row ${lineOf(rows, "922")}: @bestalumni.net address under E-Mail`,
        `row ${lineOf(rows, "925")}: end date missing or unreadable`,
        "",
        "Warnings:",
        `row ${lineOf(rows, "904")}: phone not understood`,
        `row ${lineOf(rows, "912")}: alias is not a @bestalumni.net address`,
        "",
      ].join("\n"),
    );

    // Those two phrases name the domain. They are not a person's address.
    const redacted = report
      .replaceAll("@bestalumni.net address under E-Mail", "")
      .replaceAll("alias is not a @bestalumni.net address", "");
    expect(redacted).not.toContain("@");
    expect(report).not.toContain("+34");
    expect(report).not.toContain("Test ");
    expect(report).not.toContain("/20");
  });
});

describe("isLocalSupabaseUrl", () => {
  it("accepts localhost and 127.0.0.1 on http or https, with or without a port", () => {
    expect(isLocalSupabaseUrl("http://localhost")).toBe(true);
    expect(isLocalSupabaseUrl("https://localhost")).toBe(true);
    expect(isLocalSupabaseUrl("http://localhost:54321")).toBe(true);
    expect(isLocalSupabaseUrl("https://localhost:54321")).toBe(true);
    expect(isLocalSupabaseUrl("http://127.0.0.1")).toBe(true);
    expect(isLocalSupabaseUrl("https://127.0.0.1")).toBe(true);
    expect(isLocalSupabaseUrl("http://127.0.0.1:54321")).toBe(true);
    expect(isLocalSupabaseUrl("https://127.0.0.1:54321")).toBe(true);
    expect(isLocalSupabaseUrl("http://127.0.0.1:54321/")).toBe(true);
  });

  it("refuses a hosted project, a lookalike host and an empty string", () => {
    expect(isLocalSupabaseUrl("https://abcdefghijklmnopqrst.supabase.co")).toBe(false);
    expect(isLocalSupabaseUrl("http://localhost.example.com")).toBe(false);
    expect(isLocalSupabaseUrl("https://localhost.example.com:443")).toBe(false);
    expect(isLocalSupabaseUrl("")).toBe(false);
  });
});

describe("formatWriteReport", () => {
  it("counts rows and prints no name, email or phone", () => {
    const report = formatWriteReport({
      created: [2, 3, 4],
      alreadyThere: [6, 10],
      numberTaken: [20],
    });

    expect(report).toBe(
      [
        "Created: 3",
        "Already there: 2",
        "Member number already in the database: 1",
        "row 6: already there",
        "row 10: already there",
        "row 20: member number already in the database",
        "",
      ].join("\n"),
    );
    expect(report).not.toContain("@");
    expect(report).not.toContain("+34");
    expect(report).not.toContain("Test ");
  });
});

function personToWrite(line: number, memberNumber: number): ImportPerson {
  return {
    line,
    memberNumber,
    firstName: "Test",
    surname: `Person ${memberNumber}`,
    whatsappNumber: "+34600000999",
    emails: [
      {
        address: `member.${memberNumber}@example.com`,
        kind: "personal",
        isPrimary: true,
      },
    ],
    status: "member",
    startedAt: new Date("2019-01-28T00:00:00.000Z"),
    endsAt: new Date("2030-02-05T00:00:00.000Z"),
    note: null,
  };
}

describe("writeImportPlan", () => {
  it("keeps each row under the word import_member returns, in file order", async () => {
    const args: unknown[] = [];
    const outcomes = ["created", "already_there", "number_taken"];
    const client = {
      rpc: async (_name: string, received: unknown) => {
        args.push(received);
        return { data: outcomes[args.length - 1], error: null };
      },
    };
    const plan: ImportPlan = {
      people: [personToWrite(2, 901), personToWrite(5, 902), personToWrite(8, 903)],
      notImported: [],
      warnings: [],
      emptyRows: 0,
    };

    const result = await writeImportPlan(client as unknown as SupabaseClient, plan);

    expect(result).toEqual({ created: [2], alreadyThere: [5], numberTaken: [8] });
    expect(args[0]).toEqual({
      p_member_number: 901,
      p_first_name: "Test",
      p_surname: "Person 901",
      p_whatsapp_number: "+34600000999",
      p_emails: [{ address: "member.901@example.com", kind: "personal", is_primary: true }],
      p_status: "member",
      p_started_at: "2019-01-28T00:00:00.000Z",
      p_ends_at: "2030-02-05T00:00:00.000Z",
      p_note: null,
    });
  });

  it("stops on an rpc error and names the row and the Postgres code only", async () => {
    let calls = 0;
    const client = {
      rpc: async () => {
        calls += 1;
        return {
          data: null,
          error: {
            code: "23505",
            message:
              "duplicate key value violates unique constraint emails_address_lower_key for member.901@example.com Test Person +34600000999",
          },
        };
      },
    };
    const plan: ImportPlan = {
      people: [personToWrite(4, 901), personToWrite(5, 902)],
      notImported: [],
      warnings: [],
      emptyRows: 0,
    };

    await expect(writeImportPlan(client as unknown as SupabaseClient, plan)).rejects.toThrow(
      /^import failed on row 4 \(23505\)$/,
    );
    expect(calls).toBe(1);
  });
});
