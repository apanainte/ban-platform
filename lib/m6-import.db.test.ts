import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anonClient, execute, loadLocalEnv, secretClient, signIn } from "./db-test-helpers";
import {
  formatWriteReport,
  parseCsv,
  readMembersList,
  writeImportPlan,
  type ImportPerson,
  type ImportPlan,
} from "./member-import";

// M6 part 2. Writes the synthetic members list, then removes those rows
// and puts the member number sequence back. The seed test counts rows.
const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const cli = join(repoRoot, "node_modules", ".bin", "supabase");
const samplePath = join(repoRoot, "samples", "members-list-synthetic.csv");
const asOf = new Date(Date.UTC(2026, 11, 9));
const member = "20000000-0000-4000-8000-000000000002";
const memberEmail = "synthetic.m6.member@example.com";
const takenEmail = "synthetic.m6.taken@example.com";
const deniedEmail = "synthetic.m6.denied@example.com";
const sequenceEmail = "synthetic.m6.sequence@example.com";
const sequenceNumber = 880;
const importedNumbers = [901, 902, 903, 904, 905, 907, 908, 909, 911, 912, 923, 924, 926];
let clearedTopId: string | null = null;

type PersonRow = {
  id: string;
  member_number: number;
  full_name: string;
  whatsapp_number: string | null;
  best_alumnus: boolean;
};

type EmailRow = {
  person_id: string;
  address: string;
  kind: string;
  is_primary: boolean;
};

type MembershipRow = {
  person_id: string;
  status: string;
  started_at: string;
  ends_at: string;
  source: string;
  note: string | null;
};

type AuditRow = {
  actor_id: string | null;
  action: string;
  target_person_id: string;
  details: string | null;
};

function samplePlan(): ImportPlan {
  const result = readMembersList(parseCsv(readFileSync(samplePath, "utf8")), asOf);
  if ("missingHeaders" in result) {
    throw new Error("sample is missing headers");
  }
  return result;
}

function query(sql: string): unknown[] {
  const dir = mkdtempSync(join(tmpdir(), "ban-m6-"));
  const file = join(dir, "query.sql");
  writeFileSync(file, sql);
  const stdout = execFileSync(
    cli,
    ["--log-level", "error", "db", "query", "-o", "json", "-f", file],
    { encoding: "utf8", cwd: repoRoot },
  );
  const parsed: unknown = JSON.parse(stdout);
  if (Array.isArray(parsed)) {
    return parsed;
  }
  if (parsed && typeof parsed === "object" && "rows" in parsed) {
    const rows = (parsed as { rows: unknown }).rows;
    if (Array.isArray(rows)) {
      return rows;
    }
  }
  throw new Error("Unexpected db query output");
}

function nextMemberNumber(): number {
  const rows = query(`
    select last_value, is_called
    from public.member_number_seq
  `);
  const row = rows[0] as { last_value: number | string; is_called: boolean | string } | undefined;
  if (!row) {
    throw new Error("member number sequence was not found");
  }
  const last = Number(row.last_value);
  const called = row.is_called === true || row.is_called === "true";
  return called ? last + 1 : last;
}

function cleanUp(): void {
  const numbers = [...importedNumbers, sequenceNumber].join(", ");
  const top = clearedTopId ? `'${clearedTopId}'` : "null";
  const addresses = [takenEmail, deniedEmail, sequenceEmail].map((address) => `'${address}'`).join(", ");
  execute(`
    delete from public.audit_log
    where target_person_id in (
      select id from public.people where member_number in (${numbers})
    )
    or target_person_id in (
      select person_id from public.emails where address in (${addresses})
    )
    or target_person_id = ${top};
    delete from public.people where member_number in (${numbers});
    delete from public.people
    where id in (
      select person_id from public.emails where address in (${addresses})
    )
    or id = ${top};
    perform setval(
      'public.member_number_seq',
      (select max(member_number) from public.people)
    );
    delete from public.person_auth_users
    where email_id in (
      select id from public.emails
      where address = 'synthetic.person.02@bestalumni.net'
    )
    or user_id in (select id from auth.users where email = '${memberEmail}');
    delete from auth.users
    where lower(email) in (
      select lower(id::text || '@users.invalid')
      from public.emails
      where address = 'synthetic.person.02@bestalumni.net'
    )
    or email = '${memberEmail}';
  `);
}

async function countRows(table: "outbox" | "list_subscriptions" | "whatsapp"): Promise<number> {
  const { count, error } = await secretClient()
    .from(table)
    .select("*", { count: "exact", head: true });
  if (error) {
    throw error;
  }
  return count ?? 0;
}

async function importAuditCount(): Promise<number> {
  const { count, error } = await secretClient()
    .from("audit_log")
    .select("id", { count: "exact", head: true })
    .eq("action", "import");
  if (error) {
    throw error;
  }
  return count ?? 0;
}

function deniedArgs() {
  return {
    p_member_number: 880,
    p_first_name: "Synthetic",
    p_surname: "M6 Denied",
    p_whatsapp_number: null,
    p_emails: [{ address: deniedEmail, kind: "personal", is_primary: true }],
    p_status: "member",
    p_started_at: "2020-01-01T00:00:00.000Z",
    p_ends_at: "2030-01-01T00:00:00.000Z",
    p_note: null,
  };
}

function isMidnightUtc(value: string): boolean {
  const date = new Date(value);
  return (
    !Number.isNaN(date.getTime()) &&
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0
  );
}

describe("import_member (M6 part 2)", () => {
  let memberSession: SupabaseClient;

  beforeAll(async () => {
    loadLocalEnv();
    cleanUp();
    memberSession = (
      await signIn(secretClient(), "synthetic.person.02@bestalumni.net", member)
    ).session;
  });

  afterAll(() => {
    cleanUp();
  });

  it("refuses anon and a signed-in member", async () => {
    const peopleBefore = await secretClient()
      .from("people")
      .select("id", { count: "exact", head: true });
    expect((await anonClient().rpc("import_member", deniedArgs())).error?.code).toBe("42501");
    expect((await memberSession.rpc("import_member", deniedArgs())).error?.code).toBe("42501");
    const peopleAfter = await secretClient()
      .from("people")
      .select("id", { count: "exact", head: true });
    expect(peopleAfter.count).toBe(peopleBefore.count);
    const leftover = await secretClient().from("emails").select("id").eq("address", deniedEmail);
    expect(leftover.data).toEqual([]);
  });

  it("writes the sample, then a second run creates nothing", async () => {
    const plan = samplePlan();
    expect(plan.people.map((person) => person.memberNumber)).toEqual(importedNumbers);

    const outboxBefore = await countRows("outbox");
    const listsBefore = await countRows("list_subscriptions");
    const whatsappBefore = await countRows("whatsapp");
    const auditsBefore = await importAuditCount();
    const secret = secretClient();

    const written = await writeImportPlan(secret, plan);
    expect(written.created).toEqual(plan.people.map((person) => person.line));
    expect(written.alreadyThere).toEqual([]);
    expect(written.numberTaken).toEqual([]);
    const report = formatWriteReport(written);
    expect(report).not.toContain("@");
    expect(report).not.toContain("+34");
    expect(report).not.toContain("Test ");

    const peopleResult = await secret
      .from("people")
      .select("id, member_number, full_name, whatsapp_number, best_alumnus")
      .in("member_number", importedNumbers);
    if (peopleResult.error) {
      throw peopleResult.error;
    }
    const people = (peopleResult.data ?? []) as PersonRow[];
    expect(people).toHaveLength(13);
    const byNumber = new Map(people.map((person) => [person.member_number, person]));
    const ids = people.map((person) => person.id);

    const emailsResult = await secret
      .from("emails")
      .select("person_id, address, kind, is_primary")
      .in("person_id", ids);
    if (emailsResult.error) {
      throw emailsResult.error;
    }
    const emails = (emailsResult.data ?? []) as EmailRow[];
    const emailsOf = (personId: string) =>
      emails
        .filter((email) => email.person_id === personId)
        .sort((left, right) => left.address.localeCompare(right.address));

    const membershipResult = await secret
      .from("memberships")
      .select("person_id, status, started_at, ends_at, source, note")
      .in("person_id", ids);
    if (membershipResult.error) {
      throw membershipResult.error;
    }
    const memberships = (membershipResult.data ?? []) as MembershipRow[];
    expect(memberships).toHaveLength(13);
    const membershipOf = (personId: string) =>
      memberships.find((membership) => membership.person_id === personId);

    for (const planned of plan.people) {
      const stored = byNumber.get(planned.memberNumber);
      expect(stored).toMatchObject({
        full_name: `${planned.firstName} ${planned.surname}`.trim(),
        whatsapp_number: planned.whatsappNumber,
        best_alumnus: true,
      });
      if (!stored) {
        continue;
      }
      const storedEmails = emailsOf(stored.id);
      expect(storedEmails.map((email) => ({
        address: email.address,
        kind: email.kind,
        is_primary: email.is_primary,
      }))).toEqual(
        [...planned.emails]
          .sort((left, right) => left.address.localeCompare(right.address))
          .map((email) => ({
            address: email.address,
            kind: email.kind,
            is_primary: email.isPrimary,
          })),
      );
      const membership = membershipOf(stored.id);
      expect(membership).toMatchObject({
        status: planned.status,
        source: "import",
        note: planned.note,
      });
      expect(membership?.started_at).toBeTruthy();
      expect(membership?.ends_at).toBeTruthy();
      if (membership) {
        expect(isMidnightUtc(membership.started_at)).toBe(true);
        expect(isMidnightUtc(membership.ends_at)).toBe(true);
        expect(new Date(membership.started_at).toISOString()).toBe(planned.startedAt.toISOString());
        expect(new Date(membership.ends_at).toISOString()).toBe(planned.endsAt.toISOString());
      }
    }

    const stored902 = byNumber.get(902);
    expect(stored902?.whatsapp_number).toBe("+34600000002");
    expect(stored902 ? emailsOf(stored902.id) : []).toEqual([
      { person_id: stored902?.id, address: "member.two@example.com", kind: "personal", is_primary: true },
    ]);

    expect(membershipOf(byNumber.get(907)?.id ?? "")).toMatchObject({
      status: "suspended",
      note: "Excluded by the general assembly",
      source: "import",
    });
    expect(membershipOf(byNumber.get(908)?.id ?? "")).toMatchObject({
      status: "cancelled",
      source: "import",
    });

    const stored909 = byNumber.get(909);
    expect(stored909 ? emailsOf(stored909.id) : []).toEqual([
      {
        person_id: stored909?.id,
        address: "synthetic.member.09@bestalumni.net",
        kind: "ban",
        is_primary: true,
      },
    ]);

    const stored911 = byNumber.get(911);
    const emails911 = stored911 ? emailsOf(stored911.id) : [];
    expect(emails911).toHaveLength(3);
    expect(emails911.filter((email) => email.is_primary)).toEqual([
      expect.objectContaining({ kind: "personal", is_primary: true }),
    ]);

    const auditResult = await secret
      .from("audit_log")
      .select("actor_id, action, target_person_id, details")
      .in("target_person_id", ids);
    if (auditResult.error) {
      throw auditResult.error;
    }
    const audits = (auditResult.data ?? []) as AuditRow[];
    expect(audits).toHaveLength(13);
    expect(audits.map((row) => row.action)).toEqual(Array(13).fill("import"));
    expect(new Set(audits.map((row) => row.target_person_id))).toEqual(new Set(ids));
    for (const row of audits) {
      expect(row.actor_id).toBeNull();
      expect(row.details).toBeNull();
    }
    expect(await importAuditCount()).toBe(auditsBefore + 13);

    expect(await countRows("outbox")).toBe(outboxBefore);
    expect(await countRows("list_subscriptions")).toBe(listsBefore);
    expect(await countRows("whatsapp")).toBe(whatsappBefore);
    const outboxForPeople = await secret.from("outbox").select("id").in("person_id", ids);
    expect(outboxForPeople.data).toEqual([]);
    const listsForPeople = await secret.from("list_subscriptions").select("person_id").in("person_id", ids);
    expect(listsForPeople.data).toEqual([]);
    const whatsappForPeople = await secret.from("whatsapp").select("person_id").in("person_id", ids);
    expect(whatsappForPeople.data).toEqual([]);

    expect(nextMemberNumber()).toBe(927);

    const again = await writeImportPlan(secret, plan);
    expect(again.created).toEqual([]);
    expect(again.alreadyThere).toEqual(plan.people.map((person) => person.line));
    expect(again.numberTaken).toEqual([]);
    const stillThere = await secret
      .from("people")
      .select("id", { count: "exact", head: true })
      .in("member_number", importedNumbers);
    expect(stillThere.count).toBe(13);
    expect(await importAuditCount()).toBe(auditsBefore + 13);
    expect(await countRows("outbox")).toBe(outboxBefore);
    expect(nextMemberNumber()).toBe(927);
  });

  it("returns number_taken when the member number is taken and the emails are new", async () => {
    const secret = secretClient();
    const beforePeople = await secret
      .from("people")
      .select("id", { count: "exact", head: true });
    const beforeAudits = await importAuditCount();
    const beforeNext = nextMemberNumber();
    const existing = await secret
      .from("emails")
      .select("address")
      .eq("address", "member.two@example.com");
    expect(existing.data).toHaveLength(1);

    const occupant = samplePlan().people.find((person) => person.memberNumber === 902);
    if (!occupant) {
      throw new Error("902 was not in the sample plan");
    }
    const taken: ImportPerson = {
      ...occupant,
      line: 99,
      emails: [{ address: takenEmail, kind: "personal", isPrimary: true }],
      firstName: "Synthetic",
      surname: "M6 Taken",
      whatsappNumber: "+34600000880",
    };
    const plan: ImportPlan = { people: [taken], notImported: [], warnings: [], emptyRows: 0 };

    const result = await writeImportPlan(secret, plan);
    expect(result).toEqual({ created: [], alreadyThere: [], numberTaken: [99] });

    const inserted = await secret.from("emails").select("id").eq("address", takenEmail);
    expect(inserted.data).toEqual([]);
    const unchanged = await secret
      .from("people")
      .select("full_name, whatsapp_number")
      .eq("member_number", 902)
      .single();
    expect(unchanged.data).toEqual({
      full_name: `${occupant.firstName} ${occupant.surname}`,
      whatsapp_number: "+34600000002",
    });
    const stillOneEmail = await secret
      .from("emails")
      .select("address")
      .eq("address", "member.two@example.com");
    expect(stillOneEmail.data).toHaveLength(1);
    const afterPeople = await secret.from("people").select("id", { count: "exact", head: true });
    expect(afterPeople.count).toBe(beforePeople.count);
    expect(await importAuditCount()).toBe(beforeAudits);
    expect(nextMemberNumber()).toBe(beforeNext);
  });

  it("keeps the next member number above a cleared highest number", async () => {
    const top = query(`
      select id, member_number
      from public.people
      where member_number = (select max(member_number) from public.people)
    `);
    const row = top[0] as { id: string; member_number: number | string } | undefined;
    if (!row) {
      throw new Error("no member number is stored");
    }
    const oldHighest = Number(row.member_number);
    expect(importedNumbers).toContain(oldHighest);
    expect(sequenceNumber).toBeLessThan(oldHighest);
    clearedTopId = row.id;

    const beforeNext = nextMemberNumber();
    expect(beforeNext).toBeGreaterThan(oldHighest);

    execute(`
      update public.people
      set member_number = null
      where id = '${row.id}';
    `);
    const cleared = await secretClient()
      .from("people")
      .select("id, member_number")
      .eq("id", row.id)
      .single();
    expect(cleared.data).toEqual({ id: row.id, member_number: null });

    const imported = await writeImportPlan(secretClient(), {
      people: [
        {
          line: 40,
          memberNumber: sequenceNumber,
          firstName: "Synthetic",
          surname: "M6 Sequence",
          whatsappNumber: null,
          emails: [{ address: sequenceEmail, kind: "personal", isPrimary: true }],
          status: "member",
          startedAt: new Date("2020-01-01T00:00:00.000Z"),
          endsAt: new Date("2030-01-01T00:00:00.000Z"),
          note: null,
        },
      ],
      notImported: [],
      warnings: [],
      emptyRows: 0,
    });
    expect(imported).toEqual({ created: [40], alreadyThere: [], numberTaken: [] });
    expect(nextMemberNumber()).toBe(beforeNext);
    expect(nextMemberNumber()).toBeGreaterThan(oldHighest);

    const kept = await secretClient()
      .from("people")
      .select("id, member_number")
      .eq("id", row.id)
      .single();
    expect(kept.data).toEqual({ id: row.id, member_number: null });
  });
});
