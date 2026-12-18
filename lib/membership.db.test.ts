import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { activeMemberCases } from "./membership-cases";

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const cli = join(repoRoot, "node_modules", ".bin", "supabase");

function query(sql: string): unknown[] {
  const dir = mkdtempSync(join(tmpdir(), "ban-db-"));
  const file = join(dir, "query.sql");
  writeFileSync(file, sql);
  const stdout = execFileSync(
    cli,
    ["--log-level", "error", "db", "query", "-o", "json", "-f", file],
    { encoding: "utf8", cwd: repoRoot },
  );
  return parseRows(stdout);
}

function execute(sql: string): void {
  const dir = mkdtempSync(join(tmpdir(), "ban-db-"));
  const file = join(dir, "query.sql");
  writeFileSync(file, sql);
  execFileSync(cli, ["--log-level", "error", "db", "query", "-f", file], {
    encoding: "utf8",
    cwd: repoRoot,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function parseRows(stdout: string): unknown[] {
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
  throw new Error(`Unexpected db query output: ${stdout}`);
}

function one<T>(sql: string): T {
  const rows = query(sql);
  if (rows.length !== 1) {
    throw new Error(`Expected one row, got ${JSON.stringify(rows)}`);
  }
  return rows[0] as T;
}

function sqlTimestamp(value: string | null): string {
  if (value === null) {
    return "null::timestamptz";
  }
  return `timestamptz '${value}'`;
}

function sqlText(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

describe("is_active_member", () => {
  it("matches the same cases as the TypeScript rule", () => {
    const values = activeMemberCases
      .map(
        (item) =>
          `(${sqlText(item.name)}, ${sqlText(item.status)}, ${sqlTimestamp(item.membershipEnd)}, ${sqlTimestamp(item.asOf)}, ${item.expected}::boolean)`,
      )
      .join(",\n");

    const rows = query(`
      select
        cases.name,
        cases.expected,
        public.is_active_member(
          cases.status,
          cases.membership_end,
          cases.as_of
        ) as actual
      from (
        values
          ${values}
      ) as cases(name, status, membership_end, as_of, expected)
    `);

    expect(rows).toEqual(
      activeMemberCases.map((item) => ({
        name: item.name,
        expected: item.expected,
        actual: item.expected,
      })),
    );
  });
});

describe("seed", () => {
  it("loads the synthetic people and the messy cases from BAN's files", () => {
    const checks = one<{ checks: Record<string, number | boolean> }>(`
      select json_build_object(
        'people', (select count(*) from public.people),
        'applications', (select count(*) from public.applications),
        'emails', (select count(*) from public.emails),
        'memberships', (select count(*) from public.memberships),
        'payments', (select count(*) from public.payments),
        'local_groups', (select count(*) from public.local_groups),
        'person_local_groups', (select count(*) from public.person_local_groups),
        'roles', (select count(*) from public.roles),
        'consents', (select count(*) from public.consents),
        'mailing_lists', (select count(*) from public.mailing_lists),
        'list_subscriptions', (select count(*) from public.list_subscriptions),
        'whatsapp', (select count(*) from public.whatsapp),
        'outbox', (select count(*) from public.outbox),
        'audit_log', (select count(*) from public.audit_log),
        'stripe_events', (select count(*) from public.stripe_events),
        'admins', (select count(*) from public.roles where role = 'admin'),
        'primary_emails', (select count(*) from public.emails where is_primary),
        'null_member_numbers', (
          select count(*) from public.people where member_number is null
        ),
        'member_numbers_are_1_to_47', (
          select (
            select array_agg(member_number order by member_number)
            from public.people
            where member_number is not null
          ) = (
            select array_agg(n order by n)
            from generate_series(1, 47) as n
          )
        ),
        'applicants_have_no_payment', (
          select count(*)
          from public.people as p
          join public.emails as e
            on e.person_id = p.id and e.address in (
              'synthetic.person.03@example.com',
              'synthetic.person.04@example.com',
              'synthetic.person.05@example.com'
            )
          where not exists (
            select 1 from public.payments as pay where pay.person_id = p.id
          )
          and not exists (
            select 1 from public.memberships as m where m.person_id = p.id
          )
        ),
        'applied_has_no_reviewer', (
          select count(*)
          from public.applications
          where status = 'applied'
            and reviewed_by is null
            and reviewed_at is null
        ),
        'rejected_reason_is_in_the_audit_log', (
          select count(*)
          from public.audit_log
          where action = 'reject'
            and target_person_id = (
              select person_id
              from public.emails
              where address = 'synthetic.person.04@example.com'
            )
            and details = 'The application did not show a link to BEST. Synthetic reason, for admins only.'
        ),
        'applications_have_no_reason_column', (
          select count(*)
          from information_schema.columns
          where table_schema = 'public'
            and table_name = 'applications'
            and column_name = 'rejection_reason'
        ),
        'accepted_waiting_for_payment', (
          select count(*)
          from public.applications as a
          where a.status = 'accepted'
            and not exists (
              select 1 from public.memberships as m where m.person_id = a.person_id
            )
        ),
        'members_have_personal_and_ban_email', (
          select count(*)
          from public.people as p
          where exists (
            select 1 from public.memberships as m where m.person_id = p.id
          )
          and exists (
            select 1 from public.emails as e
            where e.person_id = p.id and e.kind = 'personal' and e.is_primary
          )
          and exists (
            select 1 from public.emails as e
            where e.person_id = p.id
              and e.kind = 'ban'
              and e.address like '%@bestalumni.net'
          )
        ),
        'payer_email_is_the_same_person', (
          select count(*)
          from public.emails as payer
          join public.emails as primary_email
            on primary_email.person_id = payer.person_id
            and primary_email.is_primary
          join public.payments as pay on pay.person_id = payer.person_id
          where payer.address = 'synthetic.payer.10@example.com'
            and payer.is_primary = false
            and primary_email.address = 'synthetic.person.10@example.com'
        ),
        'person_10_email_count', (
          select count(*)
          from public.emails
          where person_id = (
            select person_id from public.emails
            where address = 'synthetic.person.10@example.com'
          )
        ),
        'phone_without_plus', (
          select count(*) from public.people where whatsapp_number = '34600000011'
        ),
        'phone_with_00', (
          select count(*) from public.people
          where whatsapp_number = '0034600000012'
        ),
        'phone_with_parentheses', (
          select count(*) from public.people
          where whatsapp_number = '(+34) 600 000 018'
        ),
        'phone_with_spaces', (
          select count(*) from public.people
          where whatsapp_number = '+34 600 000 019'
        ),
        'shared_phone', (
          select count(*) from public.people where whatsapp_number = '+34600000021'
        ),
        'iasi_keeps_both_spellings', (
          select aliases @> array['BEST Iasi', 'Iasi ']
          from public.local_groups
          where name = 'Iasi'
        ),
        'best_iasi_is_not_a_second_group', (
          select count(*) from public.local_groups where name = 'BEST Iasi'
        ),
        'person_16_groups', (
          select count(*)
          from public.person_local_groups as link
          join public.emails as e on e.person_id = link.person_id
          where e.address = 'synthetic.person.16@example.com'
        ),
        'person_17_is_iasi', (
          select count(*)
          from public.person_local_groups as link
          join public.emails as e on e.person_id = link.person_id
          join public.local_groups as g on g.id = link.local_group_id
          where e.address = 'synthetic.person.17@example.com'
            and g.name = 'Iasi'
        ),
        'non_alumnus_has_a_connection_note', (
          select count(*)
          from public.people as p
          join public.emails as e on e.person_id = p.id
          where e.address = 'synthetic.person.15@example.com'
            and p.best_alumnus = false
            and p.connection_note is not null
            and not exists (
              select 1
              from public.person_local_groups as link
              where link.person_id = p.id
            )
        ),
        'bank_fee_payment', (
          select count(*)
          from public.payments
          where amount = 9.79
            and method = 'bank_transfer'
            and bank_reference = 'SYN-BANK-0013'
            and currency = 'EUR'
        ),
        'two_year_bank_payment', (
          select count(*)
          from public.payments as pay
          join public.memberships as m on m.id = pay.membership_id
          where pay.amount = 20
            and pay.method = 'bank_transfer'
            and pay.bank_reference = 'SYN-BANK-0014'
            and m.source = 'manual'
            and m.note is not null
            and m.ends_at = m.started_at + interval '2 years'
        ),
        'stripe_payments', (
          select count(*) from public.payments where method = 'stripe'
        ),
        'manual_payments', (
          select count(*) from public.payments where method = 'manual'
        ),
        'imported_membership', (
          select count(*) from public.memberships where source = 'import'
        ),
        'applications_have_consent', (
          select count(*)
          from public.applications as a
          where exists (
            select 1 from public.consents as c where c.person_id = a.person_id
          )
        ),
        'no_self_declared_status_column', (
          select count(*)
          from information_schema.columns
          where table_schema = 'public'
            and table_name = 'people'
            and column_name in (
              'self_declared_status',
              'claimed_status',
              'membership_status'
            )
        ),
        'no_event_or_guest_tables', (
          select count(*)
          from information_schema.tables
          where table_schema = 'public'
            and table_name in ('events', 'guests')
        ),
        'expired_yesterday', (
          select count(*)
          from public.memberships as m
          join public.emails as e on e.person_id = m.person_id
          where e.address = 'synthetic.person.08@example.com'
            and m.status = 'member'
            and m.ends_at = seeded.at - interval '1 day'
            and not public.is_active_member(m.status, m.ends_at, seeded.at)
        ),
        'expires_tomorrow', (
          select count(*)
          from public.memberships as m
          join public.emails as e on e.person_id = m.person_id
          where e.address = 'synthetic.person.09@example.com'
            and m.status = 'member'
            and public.is_active_member(m.status, m.ends_at, seeded.at)
            and not public.is_active_member(m.status, m.ends_at, m.ends_at)
        ),
        'suspended_is_not_active', (
          select count(*)
          from public.memberships as m
          where m.status = 'suspended'
            and m.ends_at > now()
            and m.note is not null
            and not public.is_active_member(m.status, m.ends_at, now())
        ),
        'cancelled_is_not_active', (
          select count(*)
          from public.memberships as m
          where m.status = 'cancelled'
            and not public.is_active_member(m.status, m.ends_at, now())
        ),
        'made_up_lists', (
          select count(*)
          from public.mailing_lists
          where group_address like '%@lists.example.com'
        )
      ) as checks
      from (
        -- The seed dates are relative to the moment the seed ran, and person 9
        -- ends a day after it. Using that moment, not now(), these checks
        -- pass on any day after a reset.
        select m.ends_at - interval '1 day' as at
        from public.memberships as m
        join public.emails as e on e.person_id = m.person_id
        where e.address = 'synthetic.person.09@example.com'
      ) as seeded
    `);

    expect(checks.checks).toEqual({
      people: 50,
      applications: 50,
      emails: 98,
      memberships: 47,
      payments: 47,
      local_groups: 12,
      person_local_groups: 50,
      roles: 1,
      consents: 50,
      mailing_lists: 3,
      list_subscriptions: 3,
      whatsapp: 3,
      outbox: 0,
      audit_log: 2,
      stripe_events: 0,
      admins: 1,
      primary_emails: 50,
      null_member_numbers: 3,
      member_numbers_are_1_to_47: true,
      applicants_have_no_payment: 3,
      applied_has_no_reviewer: 1,
      rejected_reason_is_in_the_audit_log: 1,
      applications_have_no_reason_column: 0,
      accepted_waiting_for_payment: 1,
      members_have_personal_and_ban_email: 47,
      payer_email_is_the_same_person: 1,
      person_10_email_count: 3,
      phone_without_plus: 1,
      phone_with_00: 1,
      phone_with_parentheses: 1,
      phone_with_spaces: 1,
      shared_phone: 2,
      iasi_keeps_both_spellings: true,
      best_iasi_is_not_a_second_group: 0,
      person_16_groups: 2,
      person_17_is_iasi: 1,
      non_alumnus_has_a_connection_note: 1,
      bank_fee_payment: 1,
      two_year_bank_payment: 1,
      stripe_payments: 44,
      manual_payments: 1,
      imported_membership: 1,
      applications_have_consent: 50,
      no_self_declared_status_column: 0,
      no_event_or_guest_tables: 0,
      expired_yesterday: 1,
      expires_tomorrow: 1,
      suspended_is_not_active: 1,
      cancelled_is_not_active: 1,
      made_up_lists: 3,
    });
  });
});

const rlsFunction = `
create or replace function public.test_rls_snapshot(uid uuid, db_role text)
returns json
language plpgsql
as $$
declare
  result json;
  own_person uuid := (
    select person_id from public.person_auth_users where user_id = uid limit 1
  );
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', uid, 'role', db_role)::text,
    true
  );
  perform set_config('role', db_role, true);

  select json_build_object(
    'people', (select count(*) from public.people),
    'own_people', (select count(*) from public.people where id = own_person),
    'whatsapp', (select count(*) from public.whatsapp),
    'local_groups', (select count(*) from public.local_groups),
    'audit_log', (select count(*) from public.audit_log)
  ) into result;

  return result;
end;
$$;
`;

describe("row level security", () => {
  afterAll(() => {
    execute("drop function if exists public.test_rls_snapshot(uuid, text)");
  });

  it("lets a member read only their own row, and lets an admin read the others", () => {
    execute(rlsFunction);

    const admin = snapshot(
      "10000000-0000-4000-8000-000000000001",
      "authenticated",
    );
    const member = snapshot(
      "10000000-0000-4000-8000-000000000002",
      "authenticated",
    );
    const expired = snapshot(
      "10000000-0000-4000-8000-000000000008",
      "authenticated",
    );
    const anon = snapshot(null, "anon");

    expect(admin).toEqual({
      people: 50,
      own_people: 1,
      whatsapp: 3,
      local_groups: 12,
      audit_log: 2,
    });
    expect(member).toEqual({
      people: 1,
      own_people: 1,
      whatsapp: 1,
      local_groups: 12,
      audit_log: 0,
    });
    expect(expired).toEqual({
      people: 1,
      own_people: 1,
      whatsapp: 0,
      local_groups: 12,
      audit_log: 0,
    });
    expect(anon).toEqual({
      people: 0,
      own_people: 0,
      whatsapp: 0,
      local_groups: 12,
      audit_log: 0,
    });
  });
});

function snapshot(uid: string | null, role: string): Record<string, number> {
  const uidSql = uid === null ? "null::uuid" : `'${uid}'::uuid`;
  const row = one<{ test_rls_snapshot: Record<string, number> }>(
    `select public.test_rls_snapshot(${uidSql}, '${role}')`,
  );
  return row.test_rls_snapshot;
}
