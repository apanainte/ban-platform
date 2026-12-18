import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadMembers } from "./admin-members";
import { loadPerson, reactivateMember, suspendMember } from "./admin-membership";
import { buildTodo, loadPendingRemovals, type PendingRemoval } from "./admin-todo";
import {
  anonClient,
  deleteSessionAuthUsersSql,
  execute,
  loadLocalEnv,
  secretClient,
  signIn,
} from "./db-test-helpers";
import type { SubscriptionClient } from "./stripe";

// M5 part 2: suspend and reactivate (R19), the ticks and what a deleted
// account leaves (R18). Synthetic people 971 to 976; 977 and 978 stay free,
// and 979 is never stored.
const admin = pid(971);
const target = pid(972);
const applicant = pid(973);
const member = pid(974);
const ticked = pid(975);
const expired = pid(976);
const unknown = pid(979);
const people = [admin, target, applicant, member, ticked, expired];
const pendingContact = "synthetic.m5t.gone@example.com";

function pid(n: number): string {
  return `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

function sqlList(ids: readonly string[]): string {
  return ids.map((id) => `'${id}'`).join(", ");
}

function cleanUp(): void {
  const ids = sqlList(people);
  execute(`
    delete from public.audit_log where actor_id in (${ids}) or target_person_id in (${ids});
    delete from public.pending_removals where contact like 'synthetic.m5t.%';
    delete from public.list_subscriptions where person_id in (${ids}) or ticked_by in (${ids});
    delete from public.whatsapp where person_id in (${ids}) or ticked_by in (${ids});
    ${deleteSessionAuthUsersSql(ids)}
    delete from public.people where id in (${ids});
    delete from auth.users where email like 'synthetic.m5t.%@example.com';
  `);
}

// Every subscription it lists is live. "down" makes the first call fail.
function fakeStripe(live: Record<string, string[]>, down = false) {
  const listed: string[] = [];
  const cancelled: string[] = [];
  const client: SubscriptionClient = {
    subscriptions: {
      async list({ customer }) {
        if (down) {
          throw new Error("stripe is down");
        }
        listed.push(customer);
        return {
          data: (live[customer] ?? []).map((id) => ({ id, status: "active" })),
          has_more: false,
        };
      },
      async cancel(id) {
        cancelled.push(id);
      },
    },
  };
  return { client, listed, cancelled };
}

describe("suspend, reactivate and the ticks (M5 part 2)", () => {
  let secret: SupabaseClient;
  let adminSession: SupabaseClient;
  let memberSession: SupabaseClient;
  let events: string;

  beforeAll(async () => {
    loadLocalEnv();
    cleanUp();
    execute(`
      insert into public.people (id, first_name, surname, whatsapp_number, best_alumnus, stripe_customer_id)
      values
        ('${admin}', 'Synthetic', 'M5T Admin', '+34600000971', true, null),
        ('${target}', 'Synthetic', 'M5T Target', '+34600000972', true, 'cus_m5t_person'),
        ('${applicant}', 'Synthetic', 'M5T Applicant', '+34600000973', true, null),
        ('${member}', 'Synthetic', 'M5T Member', '+34600000974', true, null),
        ('${ticked}', 'Synthetic', 'M5T Ticked', '+34600000975', true, null),
        ('${expired}', 'Synthetic', 'M5T Expired', '+34600000976', true, null);
      insert into public.emails (person_id, address, kind, is_primary)
      values
        ('${admin}', 'synthetic.m5t.admin@example.com', 'personal', true),
        ('${target}', 'synthetic.m5t.target@example.com', 'personal', true),
        ('${applicant}', 'synthetic.m5t.applicant@example.com', 'personal', true),
        ('${member}', 'synthetic.m5t.member@example.com', 'personal', true),
        ('${ticked}', 'synthetic.m5t.ticked@example.com', 'personal', true),
        ('${expired}', 'synthetic.m5t.expired@example.com', 'personal', true);
      insert into public.roles (person_id, role) values ('${admin}', 'admin');
      insert into public.applications (person_id, applied_at, status)
      values ('${applicant}', now() - interval '1 day', 'applied');
      insert into public.memberships (
        person_id, status, started_at, ends_at, source, note,
        stripe_customer_id, stripe_subscription_id
      ) values
        ('${admin}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'm5t', null, null),
        ('${target}', 'member', now() - interval '2 years', now() - interval '1 year', 'stripe', null, 'cus_m5t_old', null),
        ('${target}', 'member', now() - interval '1 month', now() + interval '11 months', 'stripe', null, 'cus_m5t', 'sub_m5t'),
        ('${member}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'm5t', null, null),
        ('${ticked}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'm5t', null, null),
        ('${expired}', 'member', now() - interval '13 months', now() - interval '1 month', 'manual', 'm5t', null, null);
      insert into public.list_subscriptions
        (person_id, mailing_list_id, wants_it, in_group, wanted_at, in_group_at, ticked_by)
      select '${target}', id, true, true, now(), now(), '${admin}'
      from public.mailing_lists where name = 'Events';
    `);
    secret = secretClient();
    adminSession = (await signIn(secret, "synthetic.m5t.admin@example.com", admin)).session;
    memberSession = (await signIn(secret, "synthetic.m5t.member@example.com", member)).session;
    const list = await secret.from("mailing_lists").select("id").eq("name", "Events").single();
    if (list.error) {
      throw list.error;
    }
    events = list.data.id;
  });

  afterAll(() => {
    cleanUp();
  });

  async function latest(personId: string) {
    const { data, error } = await secret
      .from("memberships")
      .select("status, note, ends_at")
      .eq("person_id", personId)
      .order("started_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1)
      .single();
    if (error) {
      throw error;
    }
    return data;
  }

  // The audit rows about one person, or the ones with no person when the
  // target is null, written by these people.
  async function audit(targetId: string | null) {
    const query = secret
      .from("audit_log")
      .select("actor_id, action, target_person_id, details")
      .in("actor_id", people)
      .order("created_at", { ascending: true });
    const { data, error } = await (targetId
      ? query.eq("target_person_id", targetId)
      : query.is("target_person_id", null));
    if (error) {
      throw error;
    }
    return data ?? [];
  }

  it("refuses anon, a non-admin, no reason, an admin and a person with no membership", async () => {
    const before = await latest(target);
    const suspend = (session: SupabaseClient, personId: string, reason: string) =>
      session.rpc("admin_suspend", { p_person_id: personId, p_reason: reason });
    const reactivate = (session: SupabaseClient, personId: string, reason: string) =>
      session.rpc("admin_reactivate", { p_person_id: personId, p_reason: reason });

    expect((await suspend(anonClient(), target, "Synthetic reason")).error?.code).toBe("42501");
    expect((await reactivate(anonClient(), target, "Synthetic reason")).error?.code).toBe("42501");
    expect((await suspend(memberSession, target, "Synthetic reason")).error?.message).toBe("not admin");
    expect((await reactivate(memberSession, target, "Synthetic reason")).error?.message).toBe(
      "not admin",
    );
    expect((await suspend(adminSession, target, "   ")).error?.message).toBe("reason required");
    expect((await reactivate(adminSession, target, "   ")).error?.message).toBe("reason required");
    expect((await suspend(adminSession, admin, "Synthetic reason")).error?.message).toBe(
      "admin cannot be suspended",
    );
    expect((await suspend(adminSession, applicant, "Synthetic reason")).error?.message).toBe(
      "no membership",
    );
    expect((await suspend(adminSession, unknown, "Synthetic reason")).error?.message).toBe(
      "no membership",
    );
    expect((await reactivate(adminSession, target, "Synthetic reason")).error?.message).toBe(
      "not suspended",
    );

    expect(await latest(target)).toEqual(before);
    expect(await latest(admin)).toMatchObject({ status: "member" });
    expect(await audit(target)).toEqual([]);
  });

  it("changes nothing when Stripe fails", async () => {
    const before = await latest(target);
    const result = await suspendMember(adminSession, {
      personId: target,
      reason: "Synthetic board decision",
      stripe: () => fakeStripe({}, true).client,
    });
    expect(result).toBe("stripe_failed");
    expect(await latest(target)).toEqual(before);
    expect(await audit(target)).toEqual([]);
  });

  it("refuses an admin and a person with no membership before Stripe is called", async () => {
    const stripe = vi.fn();
    for (const personId of [admin, applicant, unknown]) {
      expect(
        await suspendMember(adminSession, { personId, reason: "Synthetic reason", stripe }),
      ).toBe("refused");
    }
    expect(stripe).not.toHaveBeenCalled();
    await expect(
      suspendMember(memberSession, { personId: target, reason: "Synthetic reason", stripe }),
    ).rejects.toThrow("not admin");
    expect(stripe).not.toHaveBeenCalled();
    expect(await latest(target)).toMatchObject({ status: "member" });
  });

  it("cancels the renewal of every stored customer, then suspends, and keeps the end date", async () => {
    const before = await latest(target);
    const stripe = fakeStripe({ cus_m5t: ["sub_m5t"], cus_m5t_old: [], cus_m5t_person: ["sub_m5t_other"] });

    const result = await suspendMember(adminSession, {
      personId: target,
      reason: "  Synthetic board decision  ",
      stripe: () => stripe.client,
    });

    expect(result).toBe("suspended");
    expect([...stripe.listed].sort()).toEqual(["cus_m5t", "cus_m5t_old", "cus_m5t_person"]);
    expect([...stripe.cancelled].sort()).toEqual(["sub_m5t", "sub_m5t_other"]);
    expect(await latest(target)).toEqual({
      status: "suspended",
      note: "Synthetic board decision",
      ends_at: before.ends_at,
    });
    expect(await audit(target)).toEqual([
      {
        actor_id: admin,
        action: "suspend",
        target_person_id: target,
        details: "Synthetic board decision",
      },
    ]);
    expect(await loadPerson(adminSession, target)).toMatchObject({
      state: "suspended",
      membershipStatus: "suspended",
      membershipNote: "Synthetic board decision",
      isAdmin: false,
    });

    // Suspended and still in the Events group: they are on "to remove".
    const todo = buildTodo(await loadMembers(adminSession, new Date()), []);
    const toRemove = todo.find((section) => section.key === events)?.toRemove ?? [];
    expect(toRemove.find((row) => row.personId === target)).toMatchObject({
      contact: "synthetic.m5t.target@example.com",
      reason: "suspended",
    });

    // A second click finds nothing to suspend and does not reach Stripe.
    const again = vi.fn();
    expect(
      await suspendMember(adminSession, { personId: target, reason: "Synthetic", stripe: again }),
    ).toBe("refused");
    expect(again).not.toHaveBeenCalled();
    // The database function refuses it too, without the check in the app.
    const direct = await adminSession.rpc("admin_suspend", {
      p_person_id: target,
      p_reason: "Synthetic",
    });
    expect(direct.error?.message).toBe("not a member");
    expect(await audit(target)).toHaveLength(1);
  });

  it("reactivates with the same end date", async () => {
    const before = await latest(target);
    await reactivateMember(adminSession, { personId: target, reason: " Synthetic appeal accepted " });

    expect(await latest(target)).toEqual({
      status: "member",
      note: "Synthetic appeal accepted",
      ends_at: before.ends_at,
    });
    expect((await audit(target)).map((row) => [row.action, row.details])).toEqual([
      ["suspend", "Synthetic board decision"],
      ["reactivate", "Synthetic appeal accepted"],
    ]);
    expect(await loadPerson(adminSession, target)).toMatchObject({ state: "active" });
    await expect(
      reactivateMember(adminSession, { personId: target, reason: "Synthetic" }),
    ).rejects.toThrow("not suspended");
  });

  it("suspends an expired member, who is expired again after reactivating", async () => {
    const stripe = vi.fn();
    expect(
      await suspendMember(adminSession, { personId: expired, reason: "Synthetic reason", stripe }),
    ).toBe("suspended");
    // No stored Stripe customer, so no Stripe client is made.
    expect(stripe).not.toHaveBeenCalled();
    expect(await loadPerson(adminSession, expired)).toMatchObject({ state: "suspended" });
    await reactivateMember(adminSession, { personId: expired, reason: "Synthetic reason" });
    expect(await loadPerson(adminSession, expired)).toMatchObject({ state: "expired" });
  });

  it("ticks a mailing list group in both directions and records each change once", async () => {
    const tick = (session: SupabaseClient, personId: string, listId: string, inGroup: boolean) =>
      session.rpc("admin_set_in_group", {
        p_person_id: personId,
        p_mailing_list_id: listId,
        p_in_group: inGroup,
      });
    const row = async () =>
      (
        await secret
          .from("list_subscriptions")
          .select("wants_it, in_group, in_group_at, ticked_by")
          .eq("person_id", ticked)
          .eq("mailing_list_id", events)
          .maybeSingle()
      ).data;

    expect((await tick(anonClient(), ticked, events, true)).error?.code).toBe("42501");
    expect((await tick(memberSession, ticked, events, true)).error?.message).toBe("not admin");
    expect((await tick(adminSession, ticked, unknown, true)).error?.message).toBe("unknown list");
    expect((await tick(adminSession, unknown, events, true)).error?.message).toBe("person not found");

    // Removing someone who has no row changes nothing.
    expect((await tick(adminSession, ticked, events, false)).error).toBeNull();
    expect(await row()).toBeNull();
    expect(await audit(ticked)).toEqual([]);

    expect((await tick(adminSession, ticked, events, true)).error).toBeNull();
    expect((await tick(adminSession, ticked, events, true)).error).toBeNull();
    const added = await row();
    expect(added).toMatchObject({ wants_it: false, in_group: true, ticked_by: admin });
    expect(added?.in_group_at).not.toBeNull();

    expect((await tick(adminSession, ticked, events, false)).error).toBeNull();
    expect((await tick(adminSession, ticked, events, false)).error).toBeNull();
    expect(await row()).toEqual({
      wants_it: false,
      in_group: false,
      in_group_at: null,
      ticked_by: admin,
    });
    expect(await audit(ticked)).toEqual([
      { actor_id: admin, action: "list_added", target_person_id: ticked, details: "Events" },
      { actor_id: admin, action: "list_removed", target_person_id: ticked, details: "Events" },
    ]);
  });

  it("ticks the WhatsApp community in both directions and records each change once", async () => {
    const tick = (session: SupabaseClient, personId: string, inCommunity: boolean) =>
      session.rpc("admin_set_in_community", { p_person_id: personId, p_in: inCommunity });
    const row = async () =>
      (
        await secret
          .from("whatsapp")
          .select("invite_opened_at, in_community_at, ticked_by")
          .eq("person_id", ticked)
          .maybeSingle()
      ).data;

    expect((await tick(anonClient(), ticked, true)).error?.code).toBe("42501");
    expect((await tick(memberSession, ticked, true)).error?.message).toBe("not admin");
    expect((await tick(adminSession, unknown, true)).error?.message).toBe("person not found");

    expect((await tick(adminSession, ticked, false)).error).toBeNull();
    expect(await row()).toBeNull();

    expect((await tick(adminSession, ticked, true)).error).toBeNull();
    expect((await tick(adminSession, ticked, true)).error).toBeNull();
    const added = await row();
    expect(added).toMatchObject({ invite_opened_at: null, ticked_by: admin });
    expect(added?.in_community_at).not.toBeNull();

    expect((await tick(adminSession, ticked, false)).error).toBeNull();
    expect(await row()).toEqual({ invite_opened_at: null, in_community_at: null, ticked_by: admin });
    expect((await audit(ticked)).slice(2)).toEqual([
      { actor_id: admin, action: "whatsapp_added", target_person_id: ticked, details: null },
      { actor_id: admin, action: "whatsapp_removed", target_person_id: ticked, details: null },
    ]);
  });

  it("shows what a deleted account left to admins only, and nobody writes it directly", async () => {
    execute(`
      insert into public.pending_removals (mailing_list_id, contact)
      select id, '${pendingContact}' from public.mailing_lists where name = 'Events';
    `);
    const mine = (rows: PendingRemoval[]) => rows.filter((row) => row.contact === pendingContact);

    expect((await anonClient().from("pending_removals").select("contact")).error?.code).toBe("42501");
    expect((await memberSession.from("pending_removals").select("contact")).data).toEqual([]);
    const seen = mine(await loadPendingRemovals(adminSession));
    expect(seen).toEqual([{ id: expect.any(String), listId: events, contact: pendingContact }]);

    for (const session of [memberSession, adminSession]) {
      const inserted = await session
        .from("pending_removals")
        .insert({ mailing_list_id: null, contact: "synthetic.m5t.direct@example.com" });
      expect(inserted.error?.code).toBe("42501");
      const updated = await session
        .from("pending_removals")
        .update({ contact: "synthetic.m5t.changed@example.com" })
        .eq("id", seen[0].id);
      expect(updated.error?.code).toBe("42501");
      const deleted = await session.from("pending_removals").delete().eq("id", seen[0].id);
      expect(deleted.error?.code).toBe("42501");
    }

    const clear = (session: SupabaseClient) =>
      session.rpc("admin_clear_pending_removal", { p_id: seen[0].id });
    expect((await clear(anonClient())).error?.code).toBe("42501");
    expect((await clear(memberSession)).error?.message).toBe("not admin");
    expect(mine(await loadPendingRemovals(adminSession))).toHaveLength(1);

    expect((await clear(adminSession)).error).toBeNull();
    expect((await clear(adminSession)).error).toBeNull();
    expect(mine(await loadPendingRemovals(adminSession))).toEqual([]);
    expect(await audit(null)).toEqual([
      {
        actor_id: admin,
        action: "list_removed",
        target_person_id: null,
        details: "Events, deleted account",
      },
    ]);
  });
});
