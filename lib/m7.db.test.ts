import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { internalAuthEmail } from "./auth-address";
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
import { pageFor } from "./person-state";
import { readPersonState, type PersonSession } from "./read-person-state";
import { requestSignInLink, signInFormAnswer } from "./sign-in";

const mailpit = "http://127.0.0.1:54324";
const member = "20000000-0000-4000-8000-000000000981";
const hour = "20000000-0000-4000-8000-000000000982";
const ready = "20000000-0000-4000-8000-000000000983";
const accepted = "20000000-0000-4000-8000-000000000984";
const cancelled = "20000000-0000-4000-8000-000000000985";
const admin = "20000000-0000-4000-8000-000000000986";
const reviewer = "20000000-0000-4000-8000-000000000001";
const people = [member, hour, ready, accepted, cancelled, admin];
const memberEmail = "synthetic.m7.member@example.com";
const memberBan = "synthetic.m7.member@bestalumni.net";
const hourEmail = "synthetic.m7.hour@example.com";
const readyEmail = "synthetic.m7.ready@example.com";
const acceptedEmail = "synthetic.m7.accepted@example.com";
const cancelledEmail = "synthetic.m7.cancelled@example.com";
const adminEmail = "synthetic.m7.admin@example.com";
const unknownEmail = "nobody.m7@example.com";
const legacyEmail = "synthetic.m7.legacy@example.com";

function sqlList(ids: readonly string[]): string {
  return ids.map((id) => `'${id}'`).join(", ");
}

function cleanUp(): void {
  const ids = sqlList(people);
  execute(`
    delete from public.audit_log where actor_id in (${ids}) or target_person_id in (${ids});
    ${deleteSessionAuthUsersSql(ids)}
    delete from public.people where id in (${ids});
    delete from auth.users where email = '${legacyEmail}';
  `);
}

function seedPeople(): void {
  execute(`
    insert into public.people (id, first_name, surname, best_alumnus)
    values
      ('${member}', 'Synthetic', 'M7 Member', true),
      ('${hour}', 'Synthetic', 'M7 Hour', true),
      ('${ready}', 'Synthetic', 'M7 Ready', true),
      ('${accepted}', 'Synthetic', 'M7 Accepted', true),
      ('${cancelled}', 'Synthetic', 'M7 Cancelled', true),
      ('${admin}', 'Synthetic', 'M7 Admin', true);
    insert into public.emails (person_id, address, kind, is_primary)
    values
      ('${member}', '${memberEmail}', 'personal', true),
      ('${member}', '${memberBan}', 'ban', false),
      ('${hour}', '${hourEmail}', 'personal', true),
      ('${ready}', '${readyEmail}', 'personal', true),
      ('${accepted}', '${acceptedEmail}', 'personal', true),
      ('${cancelled}', '${cancelledEmail}', 'personal', true),
      ('${admin}', '${adminEmail}', 'personal', true);
    insert into public.memberships (person_id, status, started_at, ends_at, source, note)
    values
      ('${member}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'm7 test'),
      ('${hour}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'm7 test'),
      ('${ready}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'm7 test'),
      ('${admin}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'm7 test'),
      ('${cancelled}', 'cancelled', now() - interval '1 month', now() + interval '1 month', 'manual', 'm7 test');
    insert into public.applications (person_id, applied_at, status, reviewed_by, reviewed_at)
    values ('${accepted}', now(), 'accepted', '${reviewer}', now());
    insert into public.roles (person_id, role)
    values ('${admin}', 'admin');
  `);
}

type MailMessage = { ID: string; To?: { Address?: string }[] };

async function clearMail(): Promise<void> {
  await fetch(`${mailpit}/api/v1/messages`, { method: "DELETE" });
}

async function messages(): Promise<MailMessage[]> {
  const list = (await fetch(`${mailpit}/api/v1/messages`).then((response) => response.json())) as {
    messages?: MailMessage[];
  };
  return list.messages ?? [];
}

async function waitForMail(address: string): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const found = (await messages()).find((item) =>
      (item.To ?? []).some((to) => to.Address?.toLowerCase() === address),
    );
    if (found) {
      const full = (await fetch(`${mailpit}/api/v1/message/${found.ID}`).then((response) =>
        response.json(),
      )) as { Text?: string; HTML?: string };
      const body = `${full.Text ?? ""}\n${full.HTML ?? ""}`;
      expect(body).not.toContain("@users.invalid");
      const token = body.match(/token_hash=([^&"'\s]+)/)?.[1];
      if (!token) {
        throw new Error("sign-in mail has no token hash");
      }
      return decodeURIComponent(token);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("no sign-in mail");
}

async function recipients(): Promise<string[]> {
  return (await messages()).flatMap((item) =>
    (item.To ?? []).map((to) => to.Address?.toLowerCase() ?? ""),
  );
}

function destination(session: PersonSession): string {
  if (!session.signedIn) {
    return "/sign-in";
  }
  return session.isAdmin ? "/admin" : pageFor(session);
}

async function emailId(secret: SupabaseClient, address: string): Promise<string> {
  const { data, error } = await secret.from("emails").select("id").eq("address", address).single();
  if (error || !data) {
    throw error ?? new Error("email missing");
  }
  return data.id;
}

async function realAuthEmails(secret: SupabaseClient): Promise<string[]> {
  const found: string[] = [];
  const perPage = 50;
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await secret.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw error;
    }
    const users = data.users ?? [];
    for (const user of users) {
      const address = user.email?.toLowerCase() ?? "";
      if (!address.endsWith("@users.invalid")) {
        found.push(address || "(empty)");
      }
    }
    if (users.length < perPage) {
      break;
    }
  }
  return found;
}

async function publicOtp(email: string): Promise<{ status: number; body: string }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Missing local Supabase URL or publishable key");
  }
  const response = await fetch(`${url}/auth/v1/otp`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, create_user: true }),
  });
  return { status: response.status, body: await response.text() };
}

describe("R9a sign-in fix", () => {
  let secret: SupabaseClient;

  beforeAll(() => {
    loadLocalEnv();
    useLocalMailpit();
    process.env.NEXT_PUBLIC_SITE_URL = "http://127.0.0.1:3000";
    cleanUp();
    seedPeople();
    secret = secretClient();
    clearSignInSends("synthetic.m7.%");
  });

  afterAll(() => {
    cleanUp();
  });

  it("gives the same answer, sends the link to the real address, and keeps it out of the outbox", async () => {
    await clearMail();
    let memberResult: { sent: boolean } | undefined;
    const memberAnswer = await signInFormAnswer(async () => {
      memberResult = await requestSignInLink(secret, memberEmail);
    });
    const unknownAnswer = await signInFormAnswer(() => requestSignInLink(secret, unknownEmail));
    const cancelledAnswer = await signInFormAnswer(() => requestSignInLink(secret, cancelledEmail));
    expect(memberAnswer).toEqual(unknownAnswer);
    expect(unknownAnswer).toEqual(cancelledAnswer);
    expect(memberResult).toEqual({ sent: true });
    expect(await requestSignInLink(secret, unknownEmail)).toEqual({ sent: false });
    expect(await requestSignInLink(secret, cancelledEmail)).toEqual({ sent: false });
    expect(await requestSignInLink(secret, memberEmail)).toEqual({ sent: false });
    expect(await requestSignInLink(secret, memberBan)).toEqual({ sent: true });
    expect(await requestSignInLink(secret, acceptedEmail)).toEqual({ sent: true });
    expect(await requestSignInLink(secret, adminEmail)).toEqual({ sent: true });

    const memberToken = await waitForMail(memberEmail);
    await waitForMail(memberBan);
    const acceptedToken = await waitForMail(acceptedEmail);
    const adminToken = await waitForMail(adminEmail);
    const sentTo = await recipients();
    expect(sentTo).toContain(memberEmail);
    expect(sentTo).toContain(memberBan);
    expect(sentTo).not.toContain(cancelledEmail);
    expect(sentTo).not.toContain(unknownEmail);

    const outbox = await secret
      .from("outbox")
      .select("body")
      .in("to_address", [memberEmail, memberBan, acceptedEmail, adminEmail, cancelledEmail]);
    expect(outbox.data ?? []).toEqual([]);

    const memberId = await emailId(secret, memberEmail);
    const link = await secret
      .from("person_auth_users")
      .select("user_id")
      .eq("email_id", memberId)
      .single();
    if (link.error || !link.data) {
      throw link.error ?? new Error("link missing");
    }
    const authUser = await secret.auth.admin.getUserById(link.data.user_id);
    expect(authUser.data.user?.email?.toLowerCase()).toBe(internalAuthEmail(memberId));

    const memberClient = anonClient();
    const verified = await memberClient.auth.verifyOtp({
      token_hash: memberToken,
      type: "magiclink",
    });
    expect(verified.error).toBeNull();
    const memberSession = await readPersonState(memberClient, secret);
    expect(memberSession).toMatchObject({
      signedIn: true,
      email: memberEmail,
      state: "active",
      isAdmin: false,
    });
    expect(destination(memberSession)).toBe("/members");

    const acceptedClient = anonClient();
    expect(
      (await acceptedClient.auth.verifyOtp({ token_hash: acceptedToken, type: "magiclink" })).error,
    ).toBeNull();
    const acceptedSession = await readPersonState(acceptedClient, secret);
    expect(acceptedSession).toMatchObject({ signedIn: true, email: acceptedEmail, state: "accepted" });
    expect(destination(acceptedSession)).toBe("/pay");

    const adminClient = anonClient();
    expect(
      (await adminClient.auth.verifyOtp({ token_hash: adminToken, type: "magiclink" })).error,
    ).toBeNull();
    const adminSession = await readPersonState(adminClient, secret);
    expect(adminSession).toMatchObject({ signedIn: true, email: adminEmail, isAdmin: true });
    expect(destination(adminSession)).toBe("/admin");
  });

  it("sends nothing for a sixth link inside an hour, and sends when the minute has passed", async () => {
    const hourId = await emailId(secret, hourEmail);
    const readyId = await emailId(secret, readyEmail);
    const older = [1, 2, 3, 4, 5].map((minutes) => ({
      email_id: hourId,
      sent_at: new Date(Date.now() - minutes * 60_000 - 30_000).toISOString(),
    }));
    const inserted = await secret.from("sign_in_link_sends").insert(older);
    if (inserted.error) {
      throw inserted.error;
    }
    await clearMail();
    expect(await requestSignInLink(secret, hourEmail)).toEqual({ sent: false });
    expect(await recipients()).not.toContain(hourEmail);

    const one = await secret.from("sign_in_link_sends").insert({
      email_id: readyId,
      sent_at: new Date(Date.now() - 61_000).toISOString(),
    });
    if (one.error) {
      throw one.error;
    }
    expect(await requestSignInLink(secret, readyEmail)).toEqual({ sent: true });
    const token = await waitForMail(readyEmail);
    expect(token.length).toBeGreaterThan(10);
  });

  it("keeps two sessions, removes one auth user, and deletes the rest with the account", async () => {
    const personal = await signIn(secret, memberEmail, member);
    const ban = await signIn(secret, memberBan, member);
    expect((await personal.session.from("people").select("id").eq("id", member)).data).toEqual([
      { id: member },
    ]);
    expect((await ban.session.from("people").select("id").eq("id", member)).data).toEqual([{ id: member }]);

    const banId = await emailId(secret, memberBan);
    const removed = await personal.session.rpc("member_remove_email", { p_email_id: banId });
    expect(removed.error).toBeNull();
    expect((await secret.auth.admin.getUserById(ban.userId)).data.user).toBeNull();
    expect((await personal.session.from("people").select("id").eq("id", member)).data).toEqual([
      { id: member },
    ]);

    const deleted = await personal.session.rpc("member_delete_account");
    expect(deleted.error).toBeNull();
    expect((await secret.auth.admin.getUserById(personal.userId)).data.user).toBeNull();
    const person = await secret.from("people").select("full_name").eq("id", member).single();
    expect(person.data?.full_name).toBe("Deleted member");
  });

  it("answers the public otp endpoint the same for every kind of address", async () => {
    await clearMail();
    const samples = await Promise.all([
      publicOtp("synthetic.person.02@example.com"),
      publicOtp("synthetic.person.01@example.com"),
      publicOtp(cancelledEmail),
      publicOtp(unknownEmail),
    ]);
    const [first] = samples;
    for (const sample of samples) {
      expect(sample.status).toBe(first?.status);
      expect(sample.body).toBe(first?.body);
    }
    expect(first?.status).not.toBe(200);
    const sentTo = await recipients();
    expect(sentTo).not.toContain("synthetic.person.02@example.com");
    expect(sentTo).not.toContain("synthetic.person.01@example.com");
    expect(sentTo).not.toContain(cancelledEmail);
    expect(sentTo).not.toContain(unknownEmail);
  });

  it("leaves no auth user on a real address, and the migration delete removes one", async () => {
    expect(await realAuthEmails(secret)).toEqual([]);
    const created = await secret.auth.admin.createUser({
      email: legacyEmail,
      email_confirm: true,
    });
    if (created.error || !created.data.user) {
      throw created.error ?? new Error("auth user missing");
    }
    expect(await realAuthEmails(secret)).toEqual([legacyEmail]);
    execute(`
      delete from public.person_auth_users as link
      using auth.users as u
      where link.user_id = u.id
        and (
          u.email is null
          or split_part(lower(u.email), '@', 2) is distinct from 'users.invalid'
        );
      delete from auth.users
      where email is null
        or split_part(lower(email), '@', 2) is distinct from 'users.invalid';
    `);
    expect(await realAuthEmails(secret)).toEqual([]);
    expect((await secret.auth.admin.getUserById(created.data.user.id)).data.user).toBeNull();
  });

  it("replaces a link when its auth user is gone", async () => {
    clearSignInSends(readyEmail);
    expect(await requestSignInLink(secret, readyEmail)).toEqual({ sent: true });
    const readyId = await emailId(secret, readyEmail);
    const link = await secret.from("person_auth_users").select("user_id").eq("email_id", readyId).single();
    if (link.error || !link.data.user_id) {
      throw link.error ?? new Error("no link");
    }
    const staleId = link.data.user_id;
    const removed = await secret.auth.admin.deleteUser(staleId);
    expect(removed.error).toBeNull();

    clearSignInSends(readyEmail);
    expect(await requestSignInLink(secret, readyEmail)).toEqual({ sent: true });
    const again = await secret.from("person_auth_users").select("user_id").eq("email_id", readyId).single();
    if (again.error || !again.data.user_id) {
      throw again.error ?? new Error("no link");
    }
    expect(again.data.user_id).not.toBe(staleId);
    expect((await secret.auth.admin.getUserById(staleId)).data.user).toBeNull();
    expect((await secret.auth.admin.getUserById(again.data.user_id)).data.user?.email).toBe(
      internalAuthEmail(readyId),
    );
  });
});
