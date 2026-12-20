import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  anonClient,
  clearSignInSends,
  deleteSessionAuthUsersSql,
  execute,
  loadLocalEnv,
  secretClient,
  useLocalMailpit,
} from "./db-test-helpers";
import { requestSignInLink, signInCodeMaxFailures, verifySignInCode } from "./sign-in";

// R45: the sign-in email carries a 6-digit code beside the link. The link
// and the code are one Supabase token (ADR-028). Synthetic person 921.
const mailpit = "http://127.0.0.1:54324";
const member = "20000000-0000-4000-8000-000000000921";
const cancelled = "20000000-0000-4000-8000-000000000922";
const people = [member, cancelled];
const memberEmail = "synthetic.r45.member@example.com";
const cancelledEmail = "synthetic.r45.cancelled@example.com";
const unknownEmail = "nobody.r45@example.com";

function cleanUp(): void {
  const ids = people.map((id) => `'${id}'`).join(", ");
  execute(`
    ${deleteSessionAuthUsersSql(ids)}
    delete from public.people where id in (${ids});
  `);
}

type Mail = { ID: string; To?: { Address?: string }[] };

// Asks for a link and returns the token hash and the code from the email.
async function freshEmail(secret: SupabaseClient): Promise<{ tokenHash: string; code: string }> {
  clearSignInSends(memberEmail);
  await fetch(`${mailpit}/api/v1/messages`, { method: "DELETE" });
  expect(await requestSignInLink(secret, memberEmail)).toEqual({ sent: true });
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const list = (await fetch(`${mailpit}/api/v1/messages`).then((r) => r.json())) as { messages?: Mail[] };
    const found = (list.messages ?? []).find((m) => (m.To ?? []).some((to) => to.Address === memberEmail));
    if (found) {
      const full = (await fetch(`${mailpit}/api/v1/message/${found.ID}`).then((r) => r.json())) as { Text?: string };
      const text = full.Text ?? "";
      const tokenHash = decodeURIComponent(text.match(/token_hash=([^&"'\s]+)/)?.[1] ?? "");
      const code = text.match(/code on the sign-in page: (\d{6})/)?.[1] ?? "";
      expect(text).toContain("/sign-in/confirm?token_hash=");
      expect(text).not.toContain("@users.invalid");
      expect(tokenHash).not.toBe("");
      expect(code).toMatch(/^\d{6}$/);
      return { tokenHash, code };
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("no sign-in mail");
}

async function triesCount(secret: SupabaseClient, address: string): Promise<number> {
  const { data } = await secret.from("emails").select("id").eq("address", address).maybeSingle();
  if (!data) {
    const { count } = await secret.from("sign_in_code_tries").select("id", { count: "exact", head: true });
    return count ?? 0;
  }
  const { count } = await secret
    .from("sign_in_code_tries")
    .select("id", { count: "exact", head: true })
    .eq("email_id", data.id);
  return count ?? 0;
}

function wrongCode(code: string): string {
  return code === "000000" ? "111111" : "000000";
}

describe("sign-in code in the same email (R45)", () => {
  let secret: SupabaseClient;

  beforeAll(() => {
    loadLocalEnv();
    useLocalMailpit();
    cleanUp();
    execute(`
      insert into public.people (id, first_name, surname, best_alumnus) values
        ('${member}', 'Synthetic', 'R45 Member', true),
        ('${cancelled}', 'Synthetic', 'R45 Cancelled', true);
      insert into public.emails (person_id, address, kind, is_primary) values
        ('${member}', '${memberEmail}', 'personal', true),
        ('${cancelled}', '${cancelledEmail}', 'personal', true);
      insert into public.memberships (person_id, status, started_at, ends_at, source, note) values
        ('${member}', 'member', now() - interval '1 month', now() + interval '11 months', 'manual', 'r45'),
        ('${cancelled}', 'cancelled', now() - interval '1 month', now() + interval '1 month', 'manual', 'r45');
    `);
    secret = secretClient();
  });

  beforeEach(() => {
    execute(`delete from public.sign_in_code_tries
      where email_id in (select id from public.emails where address like 'synthetic.r45.%');`);
  });

  afterAll(() => {
    cleanUp();
  });

  it("signs in with the code alone, and the link no longer works after it", async () => {
    const { tokenHash, code } = await freshEmail(secret);
    const browser = anonClient();
    expect(await verifySignInCode(secret, browser, memberEmail, ` ${code.slice(0, 3)} ${code.slice(3)} `)).toBe(true);
    const { data } = await browser.auth.getUser();
    expect(data.user?.email).toMatch(/@users\.invalid$/);
    const link = await anonClient().auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
    expect(link.error).not.toBeNull();
    expect(await triesCount(secret, memberEmail)).toBe(0);
  });

  it("refuses the code once the link was used", async () => {
    const { tokenHash, code } = await freshEmail(secret);
    const link = await anonClient().auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
    expect(link.error).toBeNull();
    expect(await verifySignInCode(secret, anonClient(), memberEmail, code)).toBe(false);
  });

  it("stops the right code after five wrong ones, and counts nothing for an unknown address", async () => {
    const { code } = await freshEmail(secret);
    for (let attempt = 0; attempt < signInCodeMaxFailures; attempt += 1) {
      expect(await verifySignInCode(secret, anonClient(), memberEmail, wrongCode(code))).toBe(false);
    }
    expect(await triesCount(secret, memberEmail)).toBe(signInCodeMaxFailures);
    // The sixth try is the right code, and it is refused like a wrong one.
    const browser = anonClient();
    expect(await verifySignInCode(secret, browser, memberEmail, code)).toBe(false);
    expect((await browser.auth.getUser()).data.user).toBeNull();

    const before = await triesCount(secret, unknownEmail);
    for (let attempt = 0; attempt <= signInCodeMaxFailures; attempt += 1) {
      expect(await verifySignInCode(secret, anonClient(), unknownEmail, "123456")).toBe(false);
    }
    expect(await triesCount(secret, unknownEmail)).toBe(before);
  });

  it("gives the code of a new email five fresh tries", async () => {
    const first = await freshEmail(secret);
    for (let attempt = 0; attempt < signInCodeMaxFailures; attempt += 1) {
      expect(await verifySignInCode(secret, anonClient(), memberEmail, wrongCode(first.code))).toBe(false);
    }
    // A new email: the wrong tries before it no longer count, so its code
    // is checked and signs in.
    const { code } = await freshEmail(secret);
    const browser = anonClient();
    expect(await verifySignInCode(secret, browser, memberEmail, code)).toBe(true);
    expect((await browser.auth.getUser()).data.user).not.toBeNull();
  });

  it("lets at most five of many tries sent at the same time through", async () => {
    const { code } = await freshEmail(secret);
    const wrong = Array.from({ length: 10 }, () =>
      verifySignInCode(secret, anonClient(), memberEmail, wrongCode(code)),
    );
    expect(await Promise.all(wrong)).toEqual(Array(10).fill(false));
    // Only five were counted, so only five reached Supabase.
    expect(await triesCount(secret, memberEmail)).toBe(signInCodeMaxFailures);
    // And the right code after them is refused.
    expect(await verifySignInCode(secret, anonClient(), memberEmail, code)).toBe(false);
  });

  it("refuses a code for a person who may not sign in", async () => {
    expect(await verifySignInCode(secret, anonClient(), cancelledEmail, "123456")).toBe(false);
    expect(await triesCount(secret, cancelledEmail)).toBe(0);
  });
});
