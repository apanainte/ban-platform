import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anonClient, deleteSessionAuthUsersSql, execute, loadLocalEnv, secretClient, signIn } from "./db-test-helpers";
import { deletePost, loadPosts, publishPost } from "./posts";

// R46: posts from the board. Synthetic people 951 to 955.
const admin = "20000000-0000-4000-8000-000000000951";
const member = "20000000-0000-4000-8000-000000000952";
const expired = "20000000-0000-4000-8000-000000000953";
const suspended = "20000000-0000-4000-8000-000000000954";
const applicant = "20000000-0000-4000-8000-000000000955";
const people = [admin, member, expired, suspended, applicant];

describe("posts from the board (R46)", () => {
  let secret: SupabaseClient;
  let adminSession: SupabaseClient;
  let memberSession: SupabaseClient;
  let expiredSession: SupabaseClient;
  let suspendedSession: SupabaseClient;
  let applicantSession: SupabaseClient;

  function cleanUp(): void {
    const ids = people.map((id) => `'${id}'`).join(", ");
    execute(`
      delete from public.posts where title like 'R46 %';
      delete from public.audit_log where actor_id in (${ids});
      ${deleteSessionAuthUsersSql(ids)}
      delete from public.people where id in (${ids});
    `);
  }

  beforeAll(async () => {
    loadLocalEnv();
    cleanUp();
    execute(`
      insert into public.people (id, first_name, surname, best_alumnus) values
        ('${admin}', 'Synthetic', 'R46 Admin', true),
        ('${member}', 'Synthetic', 'R46 Member', true),
        ('${expired}', 'Synthetic', 'R46 Expired', true),
        ('${suspended}', 'Synthetic', 'R46 Suspended', true),
        ('${applicant}', 'Synthetic', 'R46 Applicant', true);
      insert into public.emails (person_id, address, kind, is_primary) values
        ('${admin}', 'synthetic.r46.admin@example.com', 'personal', true),
        ('${member}', 'synthetic.r46.member@example.com', 'personal', true),
        ('${expired}', 'synthetic.r46.expired@example.com', 'personal', true),
        ('${suspended}', 'synthetic.r46.suspended@example.com', 'personal', true),
        ('${applicant}', 'synthetic.r46.applicant@example.com', 'personal', true);
      insert into public.roles (person_id, role) values ('${admin}', 'admin');
      insert into public.memberships (person_id, status, started_at, ends_at, source, note) values
        ('${admin}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'r46'),
        ('${member}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'r46'),
        ('${expired}', 'member', now() - interval '13 months', now() - interval '1 month', 'manual', 'r46'),
        ('${suspended}', 'suspended', now() - interval '1 month', now() + interval '11 months', 'manual', 'r46');
      -- The applicant has an application and no membership.
      insert into public.applications (person_id, applied_at, status) values ('${applicant}', now(), 'applied');
    `);
    secret = secretClient();
    adminSession = (await signIn(secret, "synthetic.r46.admin@example.com", admin)).session;
    memberSession = (await signIn(secret, "synthetic.r46.member@example.com", member)).session;
    expiredSession = (await signIn(secret, "synthetic.r46.expired@example.com", expired)).session;
    suspendedSession = (await signIn(secret, "synthetic.r46.suspended@example.com", suspended)).session;
    applicantSession = (await signIn(secret, "synthetic.r46.applicant@example.com", applicant)).session;
  });

  afterAll(() => {
    cleanUp();
  });

  it("lets an admin publish, shows the post to active members only, and audits it", async () => {
    const id = await publishPost(adminSession, {
      title: " R46 Volunteers wanted ",
      body: "Two hours a month.\nFrom anywhere.",
    });
    const mine = (await loadPosts(memberSession)).find((post) => post.id === id);
    expect(mine).toMatchObject({ title: "R46 Volunteers wanted", body: "Two hours a month.\nFrom anywhere." });
    expect((await loadPosts(adminSession)).some((post) => post.id === id)).toBe(true);
    // An expired or suspended member, an applicant and a visitor read nothing.
    expect(await loadPosts(expiredSession)).toEqual([]);
    expect(await loadPosts(suspendedSession)).toEqual([]);
    expect(await loadPosts(applicantSession)).toEqual([]);
    const visitor = await anonClient().from("posts").select("id");
    expect(visitor.data ?? []).toEqual([]);

    const { data: audit } = await secret
      .from("audit_log")
      .select("action, details")
      .eq("actor_id", admin)
      .eq("action", "post_published");
    expect(audit).toEqual([{ action: "post_published", details: "R46 Volunteers wanted" }]);

    // The home page shows the newest first, at most the number asked for.
    const second = await publishPost(adminSession, { title: "R46 Second", body: "Newer." });
    const latest = await loadPosts(memberSession, 1);
    expect(latest.map((post) => post.id)).toEqual([second]);
  });

  it("refuses a member who is not an admin, and an empty or too long post", async () => {
    await expect(publishPost(memberSession, { title: "R46 Not mine", body: "No." })).rejects.toThrow(/not admin/);
    const tooLong = await adminSession.rpc("admin_publish_post", { p_title: "R46 x", p_body: "b".repeat(4001) });
    expect(tooLong.error?.message).toBe("invalid post");
    const empty = await adminSession.rpc("admin_publish_post", { p_title: " ", p_body: "b" });
    expect(empty.error?.message).toBe("invalid post");
    // Nobody writes the table directly.
    const direct = await memberSession.from("posts").insert({ title: "R46 Direct", body: "No." });
    expect(direct.error).not.toBeNull();
  });

  it("lets an admin take a post down, and keeps its title in the audit log", async () => {
    const id = await publishPost(adminSession, { title: "R46 Mistake", body: "Oops." });
    await expect(deletePost(memberSession, id)).rejects.toThrow(/not admin/);
    await deletePost(adminSession, id);
    expect((await loadPosts(memberSession)).some((post) => post.id === id)).toBe(false);
    const { data: audit } = await secret
      .from("audit_log")
      .select("details")
      .eq("actor_id", admin)
      .eq("action", "post_deleted");
    expect(audit).toEqual([{ details: "R46 Mistake" }]);
  });
});
