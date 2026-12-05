import { afterEach, describe, expect, it } from "vitest";
import { createSupabaseClient } from "./supabase";

const urlName = "NEXT_PUBLIC_SUPABASE_URL";
const keyName = "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY";

describe("createSupabaseClient", () => {
  const previousUrl = process.env[urlName];
  const previousKey = process.env[keyName];

  afterEach(() => {
    restore(urlName, previousUrl);
    restore(keyName, previousKey);
  });

  it("refuses to start without the public environment variables", () => {
    delete process.env[urlName];
    delete process.env[keyName];

    expect(() => createSupabaseClient()).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  it("creates a client when both public variables are set", () => {
    process.env[urlName] = "http://127.0.0.1";
    process.env[keyName] = "placeholder";

    expect(createSupabaseClient()).toBeTruthy();
  });
});

function restore(name: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[name];
    return;
  }
  process.env[name] = value;
}
