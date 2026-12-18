import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadMemberDetails, loadPayments } from "./admin-member-page";
import { loadPerson, recordPayment, setName } from "./admin-membership";
import {
  deleteSessionAuthUsersSql,
  execute,
  loadLocalEnv,
  secretClient,
  signIn,
} from "./db-test-helpers";

// Phase 1: the member page and the payments page (R31), and an admin
// correcting a name (R26). Synthetic people 981 to 983.
const admin = pid(981);
const member = pid(982);
const oneWord = pid(983);
const people = [admin, member, oneWord];

function pid(n: number): string {
  return `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

function cleanUp(): void {
  const ids = people.map((id) => `'${id}'`).join(", ");
  execute(`
    delete from public.audit_log where actor_id in (${ids}) or target_person_id in (${ids});
    delete from public.outbox where person_id in (${ids});
    delete from public.payments where person_id in (${ids});
    ${deleteSessionAuthUsersSql(ids)}
    delete from public.people where id in (${ids});
  `);
}

describe("member page, payments page and name correction (Phase 1)", () => {
  let secret: SupabaseClient;
  let adminSession: SupabaseClient;
  let memberSession: SupabaseClient;

  beforeAll(async () => {
    loadLocalEnv();
    cleanUp();
    execute(`
      insert into public.people (
        id, first_name, surname, whatsapp_number, best_alumnus,
        location_city, location_country, birth_day, birth_month
      ) values
        ('${admin}', 'Synthetic', 'P1 Admin', '+34600000981', true, null, null, null, null),
        ('${member}', 'Synthetic', 'P1 Member', '+34600000982', true,
          'Synthetic City', 'Synthetic Country', 29, 2),
        ('${oneWord}', 'Synthetic', '', null, true, null, null, null, null);
      insert into public.emails (person_id, address, kind, is_primary) values
        ('${admin}', 'synthetic.p1.admin@example.com', 'personal', true),
        ('${member}', 'synthetic.p1.member@example.com', 'personal', true),
        ('${oneWord}', 'synthetic.p1.oneword@example.com', 'personal', true);
      insert into public.roles (person_id, role) values ('${admin}', 'admin');
      insert into public.memberships (person_id, status, started_at, ends_at, source, note) values
        ('${admin}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'p1'),
        ('${member}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'p1');
    `);
    secret = secretClient();
    adminSession = (await signIn(secret, "synthetic.p1.admin@example.com", admin)).session;
    memberSession = (await signIn(secret, "synthetic.p1.member@example.com", member)).session;
  });

  afterAll(() => {
    cleanUp();
  });

  it("shows the profile, and nothing for an ID that is not a person", async () => {
    expect(await loadMemberDetails(adminSession, member)).toMatchObject({
      firstName: "Synthetic",
      surname: "P1 Member",
      location: "Synthetic City, Synthetic Country",
      birthday: "29 February",
    });
    expect(await loadMemberDetails(adminSession, "not-an-id")).toBeNull();
    expect(await loadPerson(adminSession, "synthetic.p1.member@example.com")).toBeNull();
  });

  it("lets an admin correct a name, with the old name in the audit log (R26)", async () => {
    await setName(adminSession, { personId: oneWord, firstName: " Synthetic ", surname: "Corrected  P1" });
    const { data } = await secret.from("people").select("first_name, surname, full_name").eq("id", oneWord).single();
    expect(data).toEqual({ first_name: "Synthetic", surname: "Corrected P1", full_name: "Synthetic Corrected P1" });
    const { data: audit } = await secret
      .from("audit_log")
      .select("actor_id, action, details")
      .eq("target_person_id", oneWord);
    expect(audit).toEqual([{ actor_id: admin, action: "set_name", details: "Was: Synthetic" }]);

    await expect(setName(adminSession, { personId: oneWord, firstName: "Synthetic", surname: " " })).rejects.toThrow(
      /invalid name/,
    );
    const refused = await memberSession.rpc("admin_set_name", {
      p_person_id: member,
      p_first_name: "Changed",
      p_surname: "By Member",
    });
    expect(refused.error?.message).toBe("not admin");
  });

  it("shows a payment recorded on the payments page, and audits it (R31)", async () => {
    await recordPayment(adminSession, {
      personId: member,
      method: "bank_transfer",
      amount: 10,
      currency: "EUR",
      paidOn: "2026-12-01",
      bankReference: "SYNTHETIC-P1",
      endsAt: new Date("2027-12-01T00:00:00.000Z"),
      note: "Synthetic payment.",
    });
    expect(await loadPayments(adminSession, member)).toEqual([
      { paidOn: "2026-12-01", amount: "10.00", currency: "EUR", method: "bank_transfer", bankReference: "SYNTHETIC-P1" },
    ]);
    const { data: audit } = await secret
      .from("audit_log")
      .select("action")
      .eq("target_person_id", member)
      .eq("action", "record_payment");
    expect(audit).toHaveLength(1);
  });
});
