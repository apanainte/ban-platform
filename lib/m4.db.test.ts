import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  anonClient,
  deleteSessionAuthUsersSql,
  execute,
  loadLocalEnv,
  secretClient,
  signIn,
} from "./db-test-helpers";

// M4 part 1: the member functions (R10 to R12). Synthetic people 941 to 943.
const member = "20000000-0000-4000-8000-000000000941";
const other = "20000000-0000-4000-8000-000000000942";
const expired = "20000000-0000-4000-8000-000000000943";
const one = "synthetic.m4.one@example.com";
const two = "synthetic.m4.two@example.com";
const three = "synthetic.m4.three@example.com";
const expiredEmail = "synthetic.m4.expired@example.com";

function cleanUp(): void {
  const ids = `'${member}', '${other}', '${expired}'`;
  execute(`
    ${deleteSessionAuthUsersSql(ids)}
    delete from public.people where id in (${ids});
    delete from auth.users where email like 'synthetic.m4.%@example.com';
  `);
}

describe("member functions (M4 part 1)", () => {
  let secret: SupabaseClient;
  let session: SupabaseClient;
  let expiredSession: SupabaseClient;
  let groups: Record<string, string>;
  let lists: Record<string, string>;

  beforeAll(async () => {
    loadLocalEnv();
    cleanUp();
    execute(`
      insert into public.people (id, first_name, surname, whatsapp_number, best_alumnus, member_number)
      values
        ('${member}', 'Synthetic', 'M4 Member', '+34600000041', true, 941),
        ('${other}', 'Synthetic', 'M4 Other', '+34600000043', true, 942),
        ('${expired}', 'Synthetic', 'M4 Expired', '+34600000044', true, 943);
      insert into public.emails (person_id, address, kind, is_primary)
      values
        ('${member}', '${one}', 'personal', true),
        ('${member}', '${two}', 'personal', false),
        ('${member}', '${three}', 'personal', false),
        ('${other}', 'synthetic.m4.other@example.com', 'personal', true),
        ('${expired}', '${expiredEmail}', 'personal', true);
      insert into public.memberships (person_id, status, started_at, ends_at, source, note)
      values
        ('${member}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'm4 test'),
        ('${other}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'm4 test'),
        ('${expired}', 'member', now() - interval '13 months', now() - interval '1 day', 'manual', 'm4 test');
      insert into public.person_local_groups (person_id, local_group_id)
      select p, id from public.local_groups, unnest(array['${member}'::uuid, '${other}'::uuid]) as p
      where name = 'Athens';
    `);
    secret = secretClient();
    session = (await signIn(secret, one, member)).session;
    expiredSession = (await signIn(secret, expiredEmail, expired)).session;
    const [groupRows, listRows] = await Promise.all([
      secret.from("local_groups").select("id, name"),
      secret.from("mailing_lists").select("id, name"),
    ]);
    groups = Object.fromEntries((groupRows.data ?? []).map((row) => [row.name, row.id]));
    lists = Object.fromEntries((listRows.data ?? []).map((row) => [row.name, row.id]));
  });

  afterAll(() => {
    cleanUp();
  });

  async function person(id: string) {
    const { data } = await secret
      .from("people")
      .select("first_name, surname, full_name, whatsapp_number, best_alumnus, member_number")
      .eq("id", id)
      .single();
    return data;
  }

  async function groupNames(id: string) {
    const { data } = await secret
      .from("person_local_groups")
      .select("local_groups(name)")
      .eq("person_id", id);
    return (data ?? []).map((row) => (row.local_groups as unknown as { name: string }).name).sort();
  }

  async function subscription(listName: string) {
    const { data } = await secret
      .from("list_subscriptions")
      .select("wants_it, in_group, wanted_at, ticked_by")
      .eq("person_id", member)
      .eq("mailing_list_id", lists[listName])
      .maybeSingle();
    return data;
  }

  // My Account (R32) saves these with the rest.
  const accountFields = {
    p_city: "Synthetic City",
    p_country: "Synthetic Country",
    p_birth_day: 7,
    p_birth_month: 3,
    p_linkedin_url: "https://www.linkedin.com/in/synthetic-m4",
    p_private_area_url: null,
  };

  it("lets a member change their own profile through the function, and nobody else's", async () => {
    const saved = await session.rpc("member_update_profile", {
      p_first_name: " Synthetic ",
      p_surname: " M4 Renamed ",
      p_whatsapp: "+34600000042",
      p_local_group_names: ["lisbon", "Madrid"],
      ...accountFields,
    });
    expect(saved.error).toBeNull();
    const account = await secret
      .from("people")
      .select("location_city, location_country, birth_day, birth_month, linkedin_url, private_area_url")
      .eq("id", member)
      .single();
    expect(account.data).toEqual({
      location_city: "Synthetic City",
      location_country: "Synthetic Country",
      birth_day: 7,
      birth_month: 3,
      linkedin_url: "https://www.linkedin.com/in/synthetic-m4",
      private_area_url: null,
    });
    expect(await person(member)).toMatchObject({
      first_name: "Synthetic",
      surname: "M4 Renamed",
      full_name: "Synthetic M4 Renamed",
      whatsapp_number: "+34600000042",
      best_alumnus: true,
      member_number: 941,
    });
    expect(await groupNames(member)).toEqual(["Lisbon", "Madrid"]);
    expect(await person(other)).toMatchObject({ full_name: "Synthetic M4 Other" });
    expect(await groupNames(other)).toEqual(["Athens"]);

    const refused = await Promise.all([
      session.rpc("member_update_profile", {
        p_first_name: "Synthetic",
        p_surname: "M4 Member",
        p_whatsapp: "600000042",
        p_local_group_names: ["Lisbon"],
        ...accountFields,
      }),
      session.rpc("member_update_profile", {
        p_first_name: "Synthetic",
        p_surname: "M4 Member",
        p_whatsapp: "+34600000042",
        p_local_group_names: [],
        ...accountFields,
      }),
      session.rpc("member_update_profile", {
        p_first_name: "Synthetic",
        p_surname: "M4 Member",
        p_whatsapp: "+34600000042",
        p_local_group_names: ["x".repeat(81)],
        ...accountFields,
      }),
      session.rpc("member_update_profile", {
        p_first_name: "Synthetic",
        p_surname: "M4 Member",
        p_whatsapp: "+34600000042",
        p_local_group_names: ["Lisbon"],
        ...accountFields,
        p_birth_day: 31,
        p_birth_month: 4,
      }),
      session.rpc("member_update_profile", {
        p_first_name: "Synthetic",
        p_surname: " ",
        p_whatsapp: "+34600000042",
        p_local_group_names: ["Lisbon"],
        ...accountFields,
      }),
    ]);
    expect(refused.map((result) => result.error?.message)).toEqual([
      "invalid whatsapp",
      "local groups required",
      "invalid local group",
      "invalid location or birthday",
      "invalid name",
    ]);
    expect(await person(member)).toMatchObject({ full_name: "Synthetic M4 Renamed" });
  });

  it("refuses direct writes to the member tables, so admin fields stay out of reach", async () => {
    const membershipBefore = await secret
      .from("memberships")
      .select("status, ends_at")
      .eq("person_id", member)
      .single();
    const writes = await Promise.all([
      session.from("people").update({ best_alumnus: false, member_number: 1 }).eq("id", member),
      session.from("emails").update({ is_primary: true }).eq("address", two),
      session.from("memberships").update({ ends_at: "2099-01-01T00:00:00Z", status: "member" }).eq("person_id", member),
      session.from("list_subscriptions").insert({
        person_id: member,
        mailing_list_id: lists.Jobs,
        wants_it: true,
        in_group: true,
        wanted_at: new Date().toISOString(),
        in_group_at: new Date().toISOString(),
        ticked_by: member,
      }),
      session.from("whatsapp").insert({ person_id: member, in_community_at: new Date().toISOString(), ticked_by: member }),
      session.from("person_local_groups").insert({ person_id: other, local_group_id: groups.Rome }),
    ]);
    for (const write of writes) {
      expect(write.error?.code).toBe("42501");
    }
    expect(await person(member)).toMatchObject({ best_alumnus: true, member_number: 941 });
    const membershipAfter = await secret
      .from("memberships")
      .select("status, ends_at")
      .eq("person_id", member)
      .single();
    expect(membershipAfter.data).toEqual(membershipBefore.data);
    expect(await subscription("Jobs")).toBeNull();
  });

  it("turns lists on and off, and every list off at once; in_group stays with the admins", async () => {
    execute(`
      insert into public.list_subscriptions
        (person_id, mailing_list_id, wants_it, in_group, wanted_at, in_group_at, ticked_by)
      select '${member}', id, true, true, now() - interval '5 days', now() - interval '4 days',
        '20000000-0000-4000-8000-000000000001'
      from public.mailing_lists where name = 'Events';
    `);

    expect((await session.rpc("member_set_list", { p_mailing_list_id: lists.Announcements, p_wants: true })).error).toBeNull();
    const first = await subscription("Announcements");
    expect(first).toMatchObject({ wants_it: true, in_group: false, ticked_by: null });
    expect(first?.wanted_at).toBeTruthy();
    await session.rpc("member_set_list", { p_mailing_list_id: lists.Announcements, p_wants: true });
    expect((await subscription("Announcements"))?.wanted_at).toBe(first?.wanted_at);

    await session.rpc("member_set_list", { p_mailing_list_id: lists.Events, p_wants: false });
    expect(await subscription("Events")).toMatchObject({ wants_it: false, in_group: true });

    await session.rpc("member_set_list", { p_mailing_list_id: lists.Jobs, p_wants: true });
    const off = await session.rpc("member_turn_off_lists");
    expect(off.error).toBeNull();
    expect(off.data).toBe(2);
    for (const name of ["Announcements", "Events", "Jobs"]) {
      expect((await subscription(name))?.wants_it).toBe(false);
    }
    expect((await subscription("Announcements"))?.wanted_at).toBe(first?.wanted_at);
    expect(await subscription("Events")).toMatchObject({ in_group: true });
  });

  it("records the first opening of the WhatsApp invite only", async () => {
    expect((await session.rpc("member_open_whatsapp_invite")).error).toBeNull();
    const read = async () =>
      (await secret.from("whatsapp").select("invite_opened_at, in_community_at").eq("person_id", member).single()).data;
    const first = await read();
    expect(first?.invite_opened_at).toBeTruthy();
    expect(first?.in_community_at).toBeNull();
    await session.rpc("member_open_whatsapp_invite");
    expect(await read()).toEqual(first);
  });

  it("chooses the primary email and removes another one together with its auth user", async () => {
    const ids = async () =>
      Object.fromEntries(
        ((await secret.from("emails").select("id, address, is_primary").eq("person_id", member)).data ?? []).map(
          (row) => [row.address, row],
        ),
      );
    let emails = await ids();
    expect((await session.rpc("member_set_primary_email", { p_email_id: emails[two].id })).error).toBeNull();
    emails = await ids();
    expect([emails[one].is_primary, emails[two].is_primary]).toEqual([false, true]);

    const third = await signIn(secret, three, member);
    expect((await third.session.from("people").select("id").eq("id", member)).data).toHaveLength(1);

    const own = await session.rpc("member_remove_email", { p_email_id: emails[one].id });
    expect(own.error?.message).toBe("signed in with this email");
    const elsewhere = await session.rpc("member_remove_email", { p_email_id: "00000000-0000-4000-8000-000000000000" });
    expect(elsewhere.error?.message).toBe("email not found");

    expect((await session.rpc("member_remove_email", { p_email_id: emails[three].id })).error).toBeNull();
    expect(Object.keys(await ids()).sort()).toEqual([one, two]);
    const link = await secret.from("person_auth_users").select("user_id").eq("user_id", third.userId);
    expect(link.data).toEqual([]);
    expect((await secret.auth.admin.getUserById(third.userId)).error).toBeTruthy();
    const after = await third.session.from("people").select("id").eq("id", member);
    expect(after.data ?? []).toEqual([]);

    expect((await session.rpc("member_remove_email", { p_email_id: emails[two].id })).error).toBeNull();
    emails = await ids();
    expect(Object.keys(emails)).toEqual([one]);
    expect(emails[one].is_primary).toBe(true);

    const last = await session.rpc("member_remove_email", { p_email_id: emails[one].id });
    expect(last.error?.message).toBe("last email");
  });

  it("lets neither an expired member nor anon call the member functions", async () => {
    const calls = (caller: SupabaseClient) =>
      Promise.all([
        caller.rpc("member_update_profile", {
          p_first_name: "Changed",
          p_surname: "Name",
          p_whatsapp: "+34600000045",
          p_local_group_names: ["Rome"],
          ...accountFields,
        }),
        caller.rpc("member_set_primary_email", { p_email_id: "00000000-0000-4000-8000-000000000000" }),
        caller.rpc("member_remove_email", { p_email_id: "00000000-0000-4000-8000-000000000000" }),
        caller.rpc("member_set_list", { p_mailing_list_id: lists.Jobs, p_wants: true }),
        caller.rpc("member_turn_off_lists"),
        caller.rpc("member_open_whatsapp_invite"),
      ]);
    for (const result of await calls(expiredSession)) {
      expect(result.error?.message).toBe("not an active member");
    }
    for (const result of await calls(anonClient())) {
      expect(result.error?.code).toBe("42501");
    }
    const helper = await session.rpc("require_active_member");
    expect(helper.error?.code).toBe("42501");

    expect(await person(expired)).toMatchObject({ full_name: "Synthetic M4 Expired" });
    const [subs, invite] = await Promise.all([
      secret.from("list_subscriptions").select("person_id").eq("person_id", expired),
      secret.from("whatsapp").select("person_id").eq("person_id", expired),
    ]);
    expect(subs.data).toEqual([]);
    expect(invite.data).toEqual([]);
  });
});
