import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { grantAdmin } from "./admin-grant";
import {
  anonClient,
  deleteSessionAuthUsersSql,
  execute,
  loadLocalEnv,
  secretClient,
  signIn,
} from "./db-test-helpers";

// R42: the last admin is kept, and admin:grant adds admins. Synthetic
// people 951 to 956. The seed admin (person 1) stays an admin throughout.
const admin = pid(951);
const member = pid(952);
const cancelled = pid(953);
const applicant = pid(954);
const suspended = pid(955);
const grantable = pid(956);
const people = [admin, member, cancelled, applicant, suspended, grantable];

function pid(n: number): string {
  return `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

const ids = people.map((id) => `'${id}'`).join(", ");

function cleanUp(): void {
  execute(`
    delete from public.audit_log where actor_id in (${ids}) or target_person_id in (${ids});
    ${deleteSessionAuthUsersSql(ids)}
    delete from public.people where id in (${ids});
  `);
}

// Runs the statements, then raises "not refused". Either way the whole
// block rolls back, so a broken trigger can never leave the stack without
// an admin. Returns the error the database gave.
function refusal(statements: string): string {
  try {
    execute(`${statements} raise exception 'not refused';`);
  } catch (error) {
    const failed = error as { stdout?: Buffer | string; stderr?: Buffer | string };
    return `${failed.stdout?.toString() ?? ""} ${failed.stderr?.toString() ?? ""}`;
  }
  return "no error";
}

describe("never without an admin (R42)", () => {
  let secret: SupabaseClient;

  async function adminIds(): Promise<string[]> {
    const { data, error } = await secret.from("roles").select("person_id").eq("role", "admin");
    if (error) {
      throw error;
    }
    return data.map((row) => row.person_id as string).sort();
  }

  beforeAll(() => {
    loadLocalEnv();
    cleanUp();
    execute(`
      insert into public.people (id, first_name, surname, whatsapp_number, best_alumnus)
      values
        ('${admin}', 'Synthetic', 'R42 Admin', '+34600000951', true),
        ('${member}', 'Synthetic', 'R42 Member', '+34600000952', true),
        ('${cancelled}', 'Synthetic', 'R42 Cancelled', '+34600000953', true),
        ('${applicant}', 'Synthetic', 'R42 Applicant', '+34600000954', true),
        ('${suspended}', 'Synthetic', 'R42 Suspended', '+34600000955', true),
        ('${grantable}', 'Synthetic', 'R42 Grantable', '+34600000956', true);
      insert into public.emails (person_id, address, kind, is_primary)
      values
        ('${admin}', 'synthetic.r42.admin@example.com', 'personal', true),
        ('${member}', 'synthetic.r42.member@example.com', 'personal', true),
        ('${cancelled}', 'synthetic.r42.cancelled@example.com', 'personal', true),
        ('${applicant}', 'synthetic.r42.applicant@example.com', 'personal', true),
        ('${suspended}', 'synthetic.r42.suspended@example.com', 'personal', true),
        ('${grantable}', 'synthetic.r42.grantable@example.com', 'personal', true);
      insert into public.roles (person_id, role) values ('${admin}', 'admin');
      insert into public.memberships (person_id, status, started_at, ends_at, source, note)
      values
        ('${member}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'r42'),
        ('${cancelled}', 'cancelled', now() - interval '1 month', now() + interval '11 months', 'manual', 'r42'),
        ('${suspended}', 'suspended', now() - interval '1 month', now() + interval '11 months', 'manual', 'r42'),
        ('${grantable}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'r42');
      insert into public.applications (person_id, applied_at, status)
      values ('${applicant}', now() - interval '1 day', 'applied');
    `);
    secret = secretClient();
  });

  afterAll(() => {
    cleanUp();
  });

  it("refuses to delete the role of the last admin", async () => {
    const before = await adminIds();
    const error = refusal(`
      delete from public.roles where role = 'admin' and person_id <> '${admin}';
      delete from public.roles where person_id = '${admin}';
    `);
    expect(error).toContain("last admin: add another admin first");
    expect(await adminIds()).toEqual(before);
  });

  it("refuses to delete the last admin as a person", async () => {
    const before = await adminIds();
    const error = refusal(`
      delete from public.roles where role = 'admin' and person_id <> '${admin}';
      delete from public.people where id = '${admin}';
    `);
    expect(error).toContain("last admin: add another admin first");
    expect(await adminIds()).toEqual(before);
  });

  it("removes an admin while another admin is left", async () => {
    execute(`delete from public.roles where person_id = '${admin}';`);
    expect(await adminIds()).not.toContain(admin);
    expect((await adminIds()).length).toBeGreaterThan(0);
  });

  it("grants the role by email, once, with an audit row", async () => {
    await expect(grantAdmin(secret, " Synthetic.R42.Member@example.com ")).resolves.toBe("granted");
    expect(await adminIds()).toContain(member);
    await expect(grantAdmin(secret, "synthetic.r42.member@example.com")).resolves.toBe("already_admin");

    const { data, error } = await secret
      .from("audit_log")
      .select("actor_id, action, details")
      .eq("target_person_id", member);
    if (error) {
      throw error;
    }
    expect(data).toEqual([{ actor_id: null, action: "admin_granted", details: "By command (R42)" }]);
  });

  it("grants an applicant, who then reaches the admin area", async () => {
    await expect(grantAdmin(secret, "synthetic.r42.applicant@example.com")).resolves.toBe("granted");
    const { session } = await signIn(secret, "synthetic.r42.applicant@example.com", applicant);
    const { data, error } = await session.rpc("is_admin");
    if (error) {
      throw error;
    }
    expect(data).toBe(true);
  });

  it("refuses an unknown email, a cancelled and a suspended person", async () => {
    await expect(grantAdmin(secret, "synthetic.r42.nobody@example.com")).resolves.toBe("unknown_email");
    await expect(grantAdmin(secret, "synthetic.r42.cancelled@example.com")).resolves.toBe("cancelled");
    await expect(grantAdmin(secret, "synthetic.r42.suspended@example.com")).resolves.toBe("suspended");
    const admins = await adminIds();
    expect(admins).not.toContain(cancelled);
    expect(admins).not.toContain(suspended);
  });

  it("is not callable from the website", async () => {
    const target = "synthetic.r42.grantable@example.com";
    const anon = await anonClient().rpc("grant_admin", { p_email: target });
    expect(anon.error?.code).toBe("42501");
    const { session } = await signIn(secret, target, grantable);
    const signedIn = await session.rpc("grant_admin", { p_email: target });
    expect(signedIn.error?.code).toBe("42501");
    expect(await adminIds()).not.toContain(grantable);
  });
});
