import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { confirmAddEmail, hashEmailToken, requestAddEmail } from "./add-email";
import {
  anonClient,
  clearSignInSends,
  deleteSessionAuthUsersSql,
  execute,
  loadLocalEnv,
  secretClient,
  signIn,
  useLocalMailpit,
} from "./db-test-helpers";
import { requestSignInLink } from "./sign-in";

// Phase 1: a member adds an email (R33, ADR-018). Synthetic people 991 to 994.
const member = pid(991);
const other = pid(992);
const lapsing = pid(993);
const leaving = pid(994);
const people = [member, other, lapsing, leaving];

function pid(n: number): string {
  return `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

const memberEmail = "synthetic.p1.add.member@example.com";
const otherEmail = "synthetic.p1.add.other@example.com";
const lapsingEmail = "synthetic.p1.add.lapsing@example.com";
const leavingEmail = "synthetic.p1.add.leaving@example.com";
const newEmail = "synthetic.p1.add.new@example.com";
const site = "http://127.0.0.1:3000";

type Mail = { to: string; subject: string; text: string };

function cleanUp(): void {
  const ids = people.map((id) => `'${id}'`).join(", ");
  clearSignInSends("synthetic.p1.add.%");
  execute(`
    delete from public.email_confirmations where person_id in (${ids});
    delete from public.audit_log where actor_id in (${ids}) or target_person_id in (${ids});
    ${deleteSessionAuthUsersSql(ids)}
    delete from public.people where id in (${ids});
  `);
}

function lastToken(mail: Mail | undefined): string {
  const link = mail?.text.match(/http\S+/)?.[0];
  return link ? (new URL(link).searchParams.get("token") ?? "") : "";
}

describe("add an email (Phase 1, R33)", () => {
  let secret: SupabaseClient;
  let memberSession: SupabaseClient;
  let leavingSession: SupabaseClient;
  const sent: Mail[] = [];

  function ask(personId: string, address: string) {
    return requestAddEmail({
      secret,
      personId,
      rawAddress: address,
      firstName: "Synthetic",
      siteUrl: site,
      shouldSend: () => true,
      send: async (mail) => {
        sent.push(mail);
      },
    });
  }

  beforeAll(async () => {
    loadLocalEnv();
    useLocalMailpit();
    cleanUp();
    execute(`
      insert into public.people (id, first_name, surname, whatsapp_number, best_alumnus) values
        ('${member}', 'Synthetic', 'Add Member', '+34600000991', true),
        ('${other}', 'Synthetic', 'Add Other', '+34600000992', true),
        ('${lapsing}', 'Synthetic', 'Add Lapsing', '+34600000993', true),
        ('${leaving}', 'Synthetic', 'Add Leaving', '+34600000994', true);
      insert into public.emails (person_id, address, kind, is_primary) values
        ('${member}', '${memberEmail}', 'personal', true),
        ('${other}', '${otherEmail}', 'personal', true),
        ('${lapsing}', '${lapsingEmail}', 'personal', true),
        ('${leaving}', '${leavingEmail}', 'personal', true);
      insert into public.memberships (person_id, status, started_at, ends_at, source, note)
      select id, 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'p1'
      from public.people where id in ('${member}', '${other}', '${lapsing}', '${leaving}');
    `);
    secret = secretClient();
    memberSession = (await signIn(secret, memberEmail, member)).session;
    leavingSession = (await signIn(secret, leavingEmail, leaving)).session;
  });

  afterAll(() => {
    cleanUp();
  });

  it("adds the address only once the link is used, and only once", async () => {
    expect(await ask(member, " Synthetic.P1.Add.New@Example.com ")).toBe("sent");
    const mail = sent.at(-1);
    expect(mail?.to).toBe(newEmail);
    expect(mail?.text).toContain("Dear Synthetic,");
    expect(mail?.text).toContain(`${site}/add-email?token=`);
    const token = lastToken(mail);

    const waiting = await secret
      .from("email_confirmations")
      .select("address, token_hash")
      .eq("person_id", member);
    expect(waiting.data).toEqual([{ address: newEmail, token_hash: hashEmailToken(token) }]);

    const exported = await memberSession.rpc("member_export_data");
    expect(exported.data.emails_waiting_for_link).toEqual([
      expect.objectContaining({ address: newEmail }),
    ]);

    // Not yet an email of the person, so it cannot sign in.
    expect(await requestSignInLink(secret, newEmail)).toEqual({ sent: false });

    expect(await confirmAddEmail(secret, token)).toBe("added");
    expect(await confirmAddEmail(secret, token)).toBe("invalid");

    const emails = await secret
      .from("emails")
      .select("address, kind, is_primary")
      .eq("person_id", member)
      .order("address");
    expect(emails.data).toEqual([
      { address: memberEmail, kind: "personal", is_primary: true },
      { address: newEmail, kind: "personal", is_primary: false },
    ]);
    const audit = await secret
      .from("audit_log")
      .select("action, actor_id")
      .eq("target_person_id", member)
      .eq("action", "add_email");
    expect(audit.data).toEqual([{ action: "add_email", actor_id: member }]);
    const left = await secret.from("email_confirmations").select("id").eq("person_id", member);
    expect(left.data).toEqual([]);

    expect(await requestSignInLink(secret, newEmail)).toEqual({ sent: true });
  });

  it("gives the same answer for a taken address, with no row and no email", async () => {
    const before = sent.length;
    expect(await ask(member, otherEmail)).toBe("sent");
    expect(await ask(member, memberEmail)).toBe("sent");
    expect(sent.length).toBe(before);
    const rows = await secret.from("email_confirmations").select("id").eq("person_id", member);
    expect(rows.data).toEqual([]);
  });

  it("refuses a wrong address, and more than 5 links a day", async () => {
    expect(await ask(member, "not an address")).toBe("invalid");
    for (let n = 1; n <= 5; n += 1) {
      expect(await ask(member, `synthetic.p1.add.many${n}@example.com`)).toBe("sent");
    }
    expect(await ask(member, "synthetic.p1.add.many6@example.com")).toBe("too_many");
    execute(`delete from public.email_confirmations where person_id = '${member}';`);
  });

  it("refuses an expired link, and deletes it", async () => {
    const token = "synthetic-expired-token";
    execute(`
      insert into public.email_confirmations (person_id, address, token_hash, created_at, expires_at)
      values ('${member}', 'synthetic.p1.add.late@example.com', '${hashEmailToken(token)}',
        now() - interval '25 hours', now() - interval '1 hour');
    `);
    expect(await confirmAddEmail(secret, token)).toBe("invalid");
    const rows = await secret.from("email_confirmations").select("id").eq("person_id", member);
    expect(rows.data).toEqual([]);
    expect(await confirmAddEmail(secret, "")).toBe("invalid");
  });

  it("refuses the link when the address was added elsewhere or the member left", async () => {
    expect(await ask(member, "synthetic.p1.add.race@example.com")).toBe("sent");
    const raceToken = lastToken(sent.at(-1));
    execute(`
      insert into public.emails (person_id, address, kind, is_primary)
      values ('${other}', 'synthetic.p1.add.race@example.com', 'personal', false);
    `);
    expect(await confirmAddEmail(secret, raceToken)).toBe("invalid");

    expect(await ask(lapsing, "synthetic.p1.add.lapsed@example.com")).toBe("sent");
    const lapsedToken = lastToken(sent.at(-1));
    execute(`
      update public.memberships set ends_at = now() - interval '1 day'
      where person_id = '${lapsing}';
    `);
    expect(await confirmAddEmail(secret, lapsedToken)).toBe("invalid");
    const lapsedEmails = await secret.from("emails").select("address").eq("person_id", lapsing);
    expect(lapsedEmails.data).toEqual([{ address: lapsingEmail }]);
  });

  it("lets only the server ask and confirm, never the browser", async () => {
    const hash = hashEmailToken("synthetic-token");
    const args = {
      p_person_id: member,
      p_address: "synthetic.p1.add.direct@example.com",
      p_token_hash: hash,
    };
    // The security review: a member who picks the token could add an
    // address without its link, and learn whether it is taken.
    const byMember = await memberSession.rpc("member_request_email", args);
    expect(byMember.error).not.toBeNull();
    const anon = await anonClient().rpc("member_request_email", args);
    expect(anon.error).not.toBeNull();
    const rows = await secret
      .from("email_confirmations")
      .select("id")
      .eq("address", "synthetic.p1.add.direct@example.com");
    expect(rows.data).toEqual([]);
    const confirmByMember = await memberSession.rpc("confirm_email", { p_token_hash: hash });
    expect(confirmByMember.error).not.toBeNull();

    const badHash = await secret.rpc("member_request_email", {
      ...args,
      p_token_hash: "not-a-hash",
    });
    expect(badHash.error?.message).toContain("invalid token");
    const notMember = await secret.rpc("member_request_email", {
      ...args,
      p_person_id: pid(999),
    });
    expect(notMember.error?.message).toContain("not an active member");
    const direct = await memberSession.from("email_confirmations").select("id");
    expect(direct.data ?? []).toEqual([]);
  });

  it("deletes the waiting addresses with the account", async () => {
    expect(await ask(leaving, "synthetic.p1.add.gone@example.com")).toBe("sent");
    const deleted = await leavingSession.rpc("member_delete_account");
    expect(deleted.error).toBeNull();
    const rows = await secret.from("email_confirmations").select("id").eq("person_id", leaving);
    expect(rows.data).toEqual([]);
  });
});
