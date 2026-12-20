import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readAdmin } from "./admin-session";
import {
  personalEmailError,
  validateApplication,
  type ApplicationDraft,
  type ValidApplication,
} from "./application";
import { submitApplication } from "./apply";
import {
  acceptedEmail,
  alreadyAppliedEmail,
  applicationReceivedEmail,
  consentVersion,
  rejectedEmail,
  storedConsent,
} from "./messages";
import { clearSignInSends, signIn as openSession, useLocalMailpit } from "./db-test-helpers";
import { countApplicationsToReview, decideApplication, loadOutbox, loadReviewQueue } from "./review";
import { requestSignInLink } from "./sign-in";

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const cli = join(repoRoot, "node_modules", ".bin", "supabase");
const mailpit = "http://127.0.0.1:54324";
const adminEmail = "synthetic.person.01@example.com";
const adminBanEmail = "synthetic.person.01@bestalumni.net";
const memberEmail = "synthetic.person.02@example.com";
const applicantEmail = "synthetic.applicant.m2@example.com";
const connectedEmail = "synthetic.connected.m2@example.com";
const noLinkedInEmail = "synthetic.nolinkedin.m2@example.com";
const newGroup = "Synthetic New Group M2";
const newBanEmail = "synthetic.newban.m2@bestalumni.net";
const rejectionReason = "Synthetic rejection, for admins only.";
const knownAcceptedEmail = "synthetic.person.05@example.com";

const createdEmails = [
  applicantEmail,
  connectedEmail,
  noLinkedInEmail,
  newBanEmail,
  adminEmail,
  adminBanEmail,
  knownAcceptedEmail,
];

function loadLocalEnv(): void {
  if (process.env.SUPABASE_SECRET_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return;
  }
  const file = join(repoRoot, ".env.local");
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) {
      continue;
    }
    const [name, ...rest] = trimmed.split("=");
    if (name && process.env[name] === undefined) {
      process.env[name] = rest.join("=");
    }
  }
}

function query(sql: string): unknown[] {
  const dir = mkdtempSync(join(tmpdir(), "ban-m2-"));
  const file = join(dir, "query.sql");
  writeFileSync(file, sql);
  const stdout = execFileSync(
    cli,
    ["--log-level", "error", "db", "query", "-o", "json", "-f", file],
    { encoding: "utf8", cwd: repoRoot },
  );
  const parsed: unknown = JSON.parse(stdout);
  if (parsed && typeof parsed === "object" && "rows" in parsed) {
    const rows = (parsed as { rows: unknown }).rows;
    if (Array.isArray(rows)) {
      return rows;
    }
  }
  throw new Error("Unexpected db query output");
}

function execute(sql: string): void {
  const dir = mkdtempSync(join(tmpdir(), "ban-m2-"));
  const file = join(dir, "query.sql");
  writeFileSync(file, sql);
  execFileSync(cli, ["--log-level", "error", "db", "query", "-f", file], {
    cwd: repoRoot,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function secretClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Missing local Supabase URL or secret key");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function publishableClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Missing local Supabase URL or publishable key");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function banDraft(email: string): ApplicationDraft {
  return {
    firstName: "Synthetic",
    surname: "Applicant M2",
    city: "Synthetic City",
    country: "Synthetic Country",
    birthDay: "7",
    birthMonth: "3",
    email,
    whatsapp: "+34 600 000 099",
    bestAlumnus: "yes",
    connectionNote: "",
    localGroups: "",
    linkedinUrl: "https://www.linkedin.com/in/synthetic-applicant-m2",
    privateAreaUrl: "",
    comments: "",
    consent: true,
    agreement: true,
  };
}

async function outboxCount(client: SupabaseClient, addresses: string[]): Promise<number> {
  const { count, error } = await client
    .from("outbox")
    .select("id", { count: "exact", head: true })
    .in("to_address", addresses);
  if (error) {
    throw error;
  }
  return count ?? 0;
}

function application(email: string, group: string, overrides: Partial<ValidApplication> = {}): ValidApplication {
  return {
    firstName: "Synthetic",
    surname: "Applicant M2",
    city: "Synthetic City",
    country: "Synthetic Country",
    birthDay: 7,
    birthMonth: 3,
    email,
    whatsapp: "+34600000099",
    bestAlumnus: true,
    connectionNote: null,
    localGroupNames: [group],
    linkedinUrl: "https://www.linkedin.com/in/synthetic-applicant-m2",
    privateAreaUrl: "https://private-area.example.com/u/synthetic-applicant-m2",
    comments: null,
    ...overrides,
  };
}

async function clearMail(): Promise<void> {
  await fetch(`${mailpit}/api/v1/messages`, { method: "DELETE" });
}

async function magicLinkFor(email: string): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const list = (await fetch(`${mailpit}/api/v1/messages`).then((response) => response.json())) as {
      messages?: { ID: string; To?: { Address?: string }[] }[];
    };
    const message = (list.messages ?? []).find((item) =>
      (item.To ?? []).some((to) => to.Address?.toLowerCase() === email),
    );
    if (message) {
      const full = (await fetch(`${mailpit}/api/v1/message/${message.ID}`).then((response) =>
        response.json(),
      )) as { HTML?: string; Text?: string };
      const body = `${full.HTML ?? ""}\n${full.Text ?? ""}`;
      const token = body.match(/token_hash=([^&"'\s]+)/)?.[1];
      if (!token) {
        throw new Error(`Sign-in mail for ${email} has no token hash`);
      }
      return decodeURIComponent(token);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No sign-in mail for ${email}`);
}

async function signIn(email: string): Promise<SupabaseClient> {
  const token = await magicLinkFor(email);
  const client = publishableClient();
  const { error } = await client.auth.verifyOtp({
    token_hash: token,
    type: "magiclink",
  });
  if (error) {
    throw error;
  }
  return client;
}

const privilegeSql = `
create or replace function public.test_m2_privileges()
returns jsonb
language plpgsql
as $$
declare
  anon_current text := 'unset';
  anon_admin text := 'unset';
  anon_active text := 'unset';
  auth_admin boolean;
  own_applications integer;
  applicant_audit integer;
  has_reason_key boolean;
  admin_reason text;
  member_review text := 'unset';
  reason_column integer;
begin
  select count(*) into reason_column
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'applications'
    and column_name = 'rejection_reason';

  begin
    execute 'set local role anon';
    perform public.current_person_id();
    anon_current := 'allowed';
  exception
    when insufficient_privilege then anon_current := 'denied';
  end;

  begin
    execute 'set local role anon';
    perform public.is_admin();
    anon_admin := 'allowed';
  exception
    when insufficient_privilege then anon_admin := 'denied';
  end;

  begin
    execute 'set local role anon';
    perform public.person_is_active('20000000-0000-4000-8000-000000000001', now());
    anon_active := 'allowed';
  exception
    when insufficient_privilege then anon_active := 'denied';
  end;

  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
  perform set_config(
    'request.jwt.claims',
    '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}',
    true
  );
  perform set_config('role', 'authenticated', true);
  auth_admin := public.is_admin();
  perform set_config('role', 'postgres', true);

  insert into public.person_auth_users (user_id, person_id)
  select '40000000-0000-4000-8000-000000000004', person_id
  from public.emails
  where address = 'synthetic.person.04@example.com';

  perform set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000004', true);
  perform set_config(
    'request.jwt.claims',
    '{"sub":"40000000-0000-4000-8000-000000000004","role":"authenticated"}',
    true
  );
  perform set_config('role', 'authenticated', true);
  select count(*) into own_applications from public.applications;
  select count(*) into applicant_audit from public.audit_log;
  select to_jsonb(a) ? 'rejection_reason' into has_reason_key
  from public.applications as a
  where a.person_id = (
    select person_id from public.emails where address = 'synthetic.person.04@example.com'
  );
  perform set_config('role', 'postgres', true);

  delete from public.person_auth_users
  where user_id = '40000000-0000-4000-8000-000000000004';

  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
  perform set_config(
    'request.jwt.claims',
    '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}',
    true
  );
  perform set_config('role', 'authenticated', true);
  select details into admin_reason
  from public.audit_log
  where action = 'reject'
    and target_person_id = (
      select person_id from public.emails where address = 'synthetic.person.04@example.com'
    );
  perform set_config('role', 'postgres', true);

  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
  perform set_config(
    'request.jwt.claims',
    '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}',
    true
  );
  perform set_config('role', 'authenticated', true);
  begin
    perform public.review_application(
      (select id from public.applications where status = 'applied' limit 1),
      'accepted',
      null,
      'subject that should not be stored',
      'should not be sent'
    );
    member_review := 'allowed';
  exception
    when others then member_review := SQLERRM;
  end;
  perform set_config('role', 'postgres', true);

  return jsonb_build_object(
    'reason_column', reason_column,
    'anon_current_person_id', anon_current,
    'anon_is_admin', anon_admin,
    'anon_person_is_active', anon_active,
    'authenticated_admin', auth_admin,
    'applicant_own_applications', own_applications,
    'applicant_audit_rows', applicant_audit,
    'applicant_row_has_reason', has_reason_key,
    'admin_can_read_reason', admin_reason,
    'member_review', member_review
  );
end;
$$;
`;

describe("M2 database access", () => {
  afterAll(() => {
    execute("drop function if exists public.test_m2_privileges()");
    execute("drop table if exists public.privilege_probe");
  });

  it("shows that anon has no unused write privileges and authenticated cannot truncate", () => {
    execute("create table public.privilege_probe (id integer)");
    const rows = query(`
      select json_build_object(
        'anon_write_grants', (
          select count(*)::int
          from information_schema.role_table_grants
          where table_schema = 'public'
            and grantee = 'anon'
            and privilege_type in (
              'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'
            )
        ),
        'authenticated_truncate', (
          select count(*)::int
          from information_schema.role_table_grants
          where table_schema = 'public'
            and grantee = 'authenticated'
            and privilege_type = 'TRUNCATE'
        ),
        'anon_insert_on_new_table', has_table_privilege('anon', 'public.privilege_probe', 'INSERT'),
        'anon_truncate_on_new_table', has_table_privilege('anon', 'public.privilege_probe', 'TRUNCATE'),
        'authenticated_truncate_on_new_table', has_table_privilege('authenticated', 'public.privilege_probe', 'TRUNCATE'),
        'authenticated_can_update_applications', has_table_privilege('authenticated', 'public.applications', 'UPDATE'),
        'authenticated_can_insert_outbox', has_table_privilege('authenticated', 'public.outbox', 'INSERT'),
        'authenticated_can_insert_audit_log', has_table_privilege('authenticated', 'public.audit_log', 'INSERT')
      ) as result
    `);
    execute("drop table public.privilege_probe");
    const result = (rows[0] as { result: Record<string, unknown> }).result;
    expect(result).toEqual({
      anon_write_grants: 0,
      authenticated_truncate: 0,
      anon_insert_on_new_table: false,
      anon_truncate_on_new_table: false,
      authenticated_truncate_on_new_table: false,
      authenticated_can_update_applications: true,
      authenticated_can_insert_outbox: true,
      authenticated_can_insert_audit_log: true,
    });
  });

  it("shows that anon cannot call the helper functions, and an applicant cannot read a rejection reason", () => {
    execute(privilegeSql);
    const rows = query("select public.test_m2_privileges() as result");
    const result = (rows[0] as { result: Record<string, unknown> }).result;

    expect(result).toMatchObject({
      reason_column: 0,
      anon_current_person_id: "denied",
      anon_is_admin: "denied",
      anon_person_is_active: "denied",
      authenticated_admin: true,
      applicant_own_applications: 1,
      applicant_audit_rows: 0,
      applicant_row_has_reason: false,
      admin_can_read_reason:
        "The application did not show a link to BEST. Synthetic reason, for admins only.",
      member_review: "not admin",
    });
  });
});

describe("apply, review and admin sign-in", () => {
  let secret: SupabaseClient;
  let madrid: string;
  let adminClient: SupabaseClient;

  beforeAll(async () => {
    loadLocalEnv();
    useLocalMailpit();
    process.env.NEXT_PUBLIC_SITE_URL = "http://127.0.0.1:3000";
    secret = secretClient();
    madrid = "madrid";
    clearSignInSends("synthetic.person.%");
    await clearMail();
  });

  afterAll(async () => {
    const { data: people } = await secret
      .from("emails")
      .select("person_id, address")
      .in("address", [applicantEmail, connectedEmail, noLinkedInEmail, newBanEmail]);
    const ids = [...new Set((people ?? []).map((row) => row.person_id))];
    if (ids.length > 0) {
      await secret.from("audit_log").delete().in("target_person_id", ids);
      await secret.from("people").delete().in("id", ids);
    }
    await secret.from("local_groups").delete().eq("name", newGroup);
    await secret.from("outbox").delete().in("to_address", createdEmails);
  });

  it("puts a new application in the queue and the received email in the outbox", async () => {
    const outcome = await submitApplication(secret, application(applicantEmail, madrid));
    expect(outcome).toBe("created");

    const { count } = await secret
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("address", applicantEmail);
    expect(count).toBe(1);

    const { data: membership } = await secret
      .from("memberships")
      .select("id")
      .eq(
        "person_id",
        (
          await secret.from("emails").select("person_id").eq("address", applicantEmail).single()
        ).data?.person_id,
      );
    expect(membership).toEqual([]);

    const sent = await requestSignInLink(secret, adminEmail);
    expect(sent).toEqual({ sent: true });
    const admin = await signIn(adminEmail);
    adminClient = admin;
    const session = await readAdmin(admin, secret);
    expect(session.ok).toBe(true);

    const queue = await loadReviewQueue(admin);
    const item = queue.find((row) => row.email === applicantEmail);
    expect(item?.fullName).toBe("Synthetic Applicant M2");
    const { data: stored } = await secret
      .from("emails")
      .select("people (first_name, surname, location_city, location_country, birth_day, birth_month)")
      .eq("address", applicantEmail)
      .single();
    expect(stored?.people).toEqual({
      first_name: "Synthetic",
      surname: "Applicant M2",
      location_city: "Synthetic City",
      location_country: "Synthetic Country",
      birth_day: 7,
      birth_month: 3,
    });
    expect(item).toMatchObject({ location: "Synthetic City, Synthetic Country", birthday: "7 March" });
    expect(item?.linkedinUrl).toBe("https://www.linkedin.com/in/synthetic-applicant-m2");
    expect(item?.bestAlumnus).toBe(true);

    const received = applicationReceivedEmail("Synthetic");
    const outbox = await loadOutbox(admin);
    expect(outbox.find((email) => email.toAddress === applicantEmail)).toMatchObject({
      template: "application_received",
      subject: received.subject,
      body: received.body,
    });
  });

  it("keeps one person when the same email applies again", async () => {
    const outcome = await submitApplication(secret, application(applicantEmail, madrid));
    expect(outcome).toBe("known");

    const { count } = await secret
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("address", applicantEmail);
    expect(count).toBe(1);

    const already = alreadyAppliedEmail(
      "Synthetic",
      { applicationStatus: "applied", membershipStatus: null, membershipEnd: null },
      new Date(),
    );
    const { data } = await secret
      .from("outbox")
      .select("template, subject, body")
      .eq("to_address", applicantEmail)
      .eq("template", "already_applied");
    expect(data).toEqual([
      { template: "already_applied", subject: already.subject, body: already.body },
    ]);

    // R47: sending the form again the same day writes no second email.
    expect(await submitApplication(secret, application(applicantEmail, madrid))).toBe("known");
    const again = await secret
      .from("outbox")
      .select("id")
      .eq("to_address", applicantEmail)
      .eq("template", "already_applied");
    expect(again.data).toHaveLength(1);
  });

  it("accepts an application into the outbox without taking payment", async () => {
    const admin = adminClient;
    const queue = await loadReviewQueue(admin);
    const item = queue.find((row) => row.email === applicantEmail);
    if (!item) {
      throw new Error("missing application");
    }
    // The number beside Applications in the menu is the queue's (R29).
    expect(await countApplicationsToReview(admin)).toBe(queue.length);
    await decideApplication(admin, item.id, "accepted", null);

    const again = await loadReviewQueue(admin);
    expect(again.find((row) => row.email === applicantEmail)).toBeUndefined();
    expect(await countApplicationsToReview(admin)).toBe(again.length);
    expect(again.length).toBe(queue.length - 1);

    const accepted = acceptedEmail("Synthetic");
    const { data } = await secret
      .from("outbox")
      .select("subject, body")
      .eq("to_address", applicantEmail)
      .eq("template", "accepted")
      .single();
    expect(data).toEqual({ subject: accepted.subject, body: accepted.body });
  });

  it("refuses an application without a surname (R26)", async () => {
    await expect(
      submitApplication(secret, application(connectedEmail, madrid, { surname: " " })),
    ).rejects.toMatchObject({ message: "invalid name" });
    const { data } = await secret.from("emails").select("id").eq("address", connectedEmail);
    expect(data).toEqual([]);
  });

  it("marks a non-alumnus and rejects them without emailing the reason", async () => {
    const outcome = await submitApplication(
      secret,
      application(connectedEmail, madrid, {
        firstName: "Synthetic",
        surname: "Connected M2",
        bestAlumnus: false,
        connectionNote: "A guest of a local group during a project week.",
        localGroupNames: [],
        linkedinUrl: "https://www.linkedin.com/in/synthetic-connected-m2",
        privateAreaUrl: null,
      }),
    );
    expect(outcome).toBe("created");

    const admin = adminClient;
    const queue = await loadReviewQueue(admin);
    const item = queue.find((row) => row.email === connectedEmail);
    expect(item?.bestAlumnus).toBe(false);
    expect(item?.connectionNote).toBe("A guest of a local group during a project week.");
    expect(item?.localGroups).toEqual([]);
    if (!item) {
      throw new Error("missing connected application");
    }

    await decideApplication(admin, item.id, "rejected", rejectionReason);
    const rejected = rejectedEmail("Synthetic");
    const { data: email } = await secret
      .from("outbox")
      .select("subject, body")
      .eq("to_address", connectedEmail)
      .eq("template", "rejected")
      .single();
    expect(email).toEqual({ subject: rejected.subject, body: rejected.body });
    expect(email?.body).not.toContain(rejectionReason);

    const { data: audit } = await secret
      .from("audit_log")
      .select("action, details")
      .eq("action", "reject")
      .eq("details", rejectionReason);
    expect(audit).toEqual([{ action: "reject", details: rejectionReason }]);
  });

  it("takes an alumnus without LinkedIn, with a connection answer, comments and both consents", async () => {
    const outcome = await submitApplication(
      secret,
      application(noLinkedInEmail, madrid, {
        firstName: "Synthetic",
        surname: "No LinkedIn M2",
        localGroupNames: ["madrid", "best iasi", newGroup],
        linkedinUrl: null,
        privateAreaUrl: null,
        connectionNote: "No Private Area access. Synthetic referral names.",
        comments: "A synthetic comment.",
      }),
    );
    expect(outcome).toBe("created");

    const item = (await loadReviewQueue(adminClient)).find((row) => row.email === noLinkedInEmail);
    expect(item).toMatchObject({
      bestAlumnus: true,
      localGroups: ["Iasi", "Madrid", newGroup],
      linkedinUrl: null,
      connectionNote: "No Private Area access. Synthetic referral names.",
      comments: "A synthetic comment.",
    });

    const { data: person } = await secret
      .from("emails")
      .select("person_id")
      .eq("address", noLinkedInEmail)
      .single();
    const { data: consent } = await secret
      .from("consents")
      .select("statement, text_version")
      .eq("person_id", person?.person_id)
      .single();
    expect(consent).toEqual({ statement: storedConsent, text_version: consentVersion });
    expect(consent?.statement).toContain("Statutes and Internal Regulations");
    expect(consent?.statement).toContain("€10");
  });

  it("refuses a known and a new @bestalumni.net address with the same error and writes nothing", async () => {
    const knownDraft = banDraft(adminBanEmail);
    const freshDraft = banDraft(newBanEmail);
    const known = validateApplication(knownDraft);
    const fresh = validateApplication(freshDraft);
    expect(known.ok).toBe(false);
    expect(fresh.ok).toBe(false);
    if (known.ok || fresh.ok) {
      return;
    }
    expect(known.errors.email).toBe(personalEmailError);
    expect(fresh.errors.email).toBe(personalEmailError);

    const before = await outboxCount(secret, [adminBanEmail, newBanEmail]);
    await expect(submitApplication(secret, application(adminBanEmail, madrid, { email: adminBanEmail }))).rejects.toThrow(
      personalEmailError,
    );
    await expect(submitApplication(secret, application(newBanEmail, madrid, { email: newBanEmail }))).rejects.toThrow(
      personalEmailError,
    );
    expect(await outboxCount(secret, [adminBanEmail, newBanEmail])).toBe(before);
    const { data } = await secret.from("emails").select("id").eq("address", newBanEmail);
    expect(data).toEqual([]);
  });

  it("stores NEXT_PUBLIC_SITE_URL in the outbox and fails when it is missing", async () => {
    const previous = process.env.NEXT_PUBLIC_SITE_URL;
    const forgedHost = "evil.example";
    process.env.NEXT_PUBLIC_SITE_URL = "http://members.example";

    await submitApplication(
      secret,
      application(knownAcceptedEmail, madrid, {
        email: knownAcceptedEmail,
        firstName: "Synthetic",
        surname: "Person 05",
      }),
    );
    const { data } = await secret
      .from("outbox")
      .select("body")
      .eq("to_address", knownAcceptedEmail)
      .eq("template", "already_applied");
    expect(data?.[0]?.body).toContain("http://members.example/sign-in");
    expect(JSON.stringify(data)).not.toContain(forgedHost);

    delete process.env.NEXT_PUBLIC_SITE_URL;
    const before = await outboxCount(secret, [knownAcceptedEmail]);
    await expect(
      submitApplication(
        secret,
        application(knownAcceptedEmail, madrid, {
          email: knownAcceptedEmail,
          firstName: "Synthetic",
          surname: "Person 05",
        }),
      ),
    ).rejects.toThrow("Missing NEXT_PUBLIC_SITE_URL");
    expect(await outboxCount(secret, [knownAcceptedEmail])).toBe(before);
    process.env.NEXT_PUBLIC_SITE_URL = previous;
  });

  it("sends nothing for an unknown email", async () => {
    await clearMail();
    expect(await requestSignInLink(secret, "nobody.m2@example.com")).toEqual({ sent: false });
    expect(await requestSignInLink(secret, "not-an-email")).toEqual({ sent: false });

    const list = (await fetch(`${mailpit}/api/v1/messages`).then((response) => response.json())) as {
      messages?: unknown[];
    };
    expect(list.messages ?? []).toEqual([]);

    const anon = publishableClient();
    const { data, error } = await anon.rpc("is_admin");
    expect(data).toBeNull();
    expect(error).toBeTruthy();
    const outbox = await anon.from("outbox").select("id");
    expect(outbox.data).toEqual([]);
  });

  it("lets the admin sign in with the other email, and refuses a signed-in member", async () => {
    await clearMail();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(await requestSignInLink(secret, adminBanEmail)).toEqual({ sent: true });
    const admin = await signIn(adminBanEmail);
    const session = await readAdmin(admin, secret);
    expect(session.ok).toBe(true);
    if (session.ok) {
      expect(session.email).toBe(adminBanEmail);
    }
    const queue = await loadReviewQueue(admin);
    expect(queue.some((row) => row.email === "synthetic.person.03@example.com")).toBe(true);

    const member = (
      await openSession(secret, memberEmail, "20000000-0000-4000-8000-000000000002")
    ).session;
    const memberSession = await readAdmin(member, secret);
    expect(memberSession).toEqual({ ok: false, reason: "not-admin" });
    expect(await loadOutbox(member)).toEqual([]);
    const applied = await member.from("applications").select("id").eq("status", "applied");
    expect(applied.data).toEqual([]);
    await expect(
      decideApplication(member, "20000000-0000-4000-8000-000000000003", "accepted", null),
    ).rejects.toThrow(/not admin/i);
  });
});
