import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clientHash, reserveApplyTry } from "./apply-limits";
import { anonClient, loadLocalEnv, secretClient } from "./db-test-helpers";

// R47, ADR-029: limits on the application form. The tries use times in
// 2031, so other tests and the local site do not change the counts.
const base = Date.parse("2031-03-01T10:00:00Z");

describe("limits on the application form (R47)", () => {
  let secret: SupabaseClient;

  beforeAll(() => {
    loadLocalEnv();
    secret = secretClient();
  });

  afterAll(async () => {
    await secret.from("apply_form_tries").delete().gte("tried_at", new Date(base - 86_400_000).toISOString());
  });

  it("allows 5 forms an hour from one address, then refuses, and again after the hour", async () => {
    const at = (minutes: number) => new Date(base + minutes * 60_000);
    for (let n = 0; n < 5; n += 1) {
      expect(await reserveApplyTry(secret, "192.0.2.1", at(n))).toBe(true);
    }
    expect(await reserveApplyTry(secret, "192.0.2.1", at(10))).toBe(false);
    expect(await reserveApplyTry(secret, "192.0.2.2", at(10))).toBe(true);
    expect(await reserveApplyTry(secret, "192.0.2.1", at(61))).toBe(true);
  });

  it("allows 50 forms an hour in all, from any addresses", async () => {
    const at = new Date(base + 5 * 3_600_000);
    const answers: boolean[] = [];
    for (let n = 0; n < 50; n += 1) {
      answers.push(await reserveApplyTry(secret, `198.51.100.${n}`, at));
    }
    expect(answers.every(Boolean)).toBe(true);
    expect(await reserveApplyTry(secret, "198.51.100.200", at)).toBe(false);
  });

  it("does not let forms sent at the same moment pass the limit together", async () => {
    const at = new Date(base + 10 * 3_600_000);
    const answers = await Promise.all(
      Array.from({ length: 10 }, () => reserveApplyTry(secret, "203.0.113.7", at)),
    );
    expect(answers.filter(Boolean)).toHaveLength(5);
  });

  it("stores only a hash of the address", async () => {
    const at = new Date(base + 15 * 3_600_000);
    expect(await reserveApplyTry(secret, "203.0.113.9", at)).toBe(true);
    const { data } = await secret
      .from("apply_form_tries")
      .select("client_hash")
      .eq("tried_at", at.toISOString());
    expect(data).toEqual([{ client_hash: clientHash("203.0.113.9") }]);
  });

  it("can't be called or read from the browser", async () => {
    const args = { p_client_hash: clientHash("203.0.113.10"), p_at: new Date(base).toISOString() };
    const anon = await anonClient().rpc("reserve_apply_try", args);
    expect(anon.error).not.toBeNull();
    const anonRead = await anonClient().from("apply_form_tries").select("id");
    expect(anonRead.error).not.toBeNull();
  });

  // Last: its rows are later than every other test here.
  it("allows 150 forms a day in all, spread over the hours", async () => {
    const day = base + 2 * 86_400_000;
    const answers: boolean[] = [];
    // 3 hours of 50, then the fourth hour: under the hourly limit, over the daily one.
    for (let n = 0; n < 150; n += 1) {
      const at = new Date(day + Math.floor(n / 50) * 3_600_000 + (n % 50) * 1000);
      answers.push(await reserveApplyTry(secret, `198.18.${Math.floor(n / 50)}.${n % 50}`, at));
    }
    expect(answers.every(Boolean)).toBe(true);
    expect(await reserveApplyTry(secret, "198.18.9.1", new Date(day + 4 * 3_600_000))).toBe(false);
    expect(await reserveApplyTry(secret, "198.18.9.1", new Date(day + 25 * 3_600_000))).toBe(true);
  });
});
