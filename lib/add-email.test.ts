import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import {
  addEmailLink,
  confirmAddEmail,
  hashEmailToken,
  newEmailToken,
  requestAddEmail,
} from "./add-email";
import { addEmailEmail, addEmailRequestedMessage } from "./messages";

type Mail = { to: string; subject: string; text: string };

function fakeClient(answer: string | null, calls: unknown[][] = []): SupabaseClient {
  return {
    rpc: async (name: string, args: unknown) => {
      calls.push([name, args]);
      return { data: answer, error: null };
    },
  } as unknown as SupabaseClient;
}

function ask(client: SupabaseClient, address: string, sent: Mail[], shouldSend = true) {
  return requestAddEmail({
    secret: client,
    personId: "20000000-0000-4000-8000-000000000001",
    rawAddress: address,
    firstName: "Synthetic",
    siteUrl: "http://127.0.0.1:3000",
    shouldSend: () => shouldSend,
    send: async (mail) => {
      sent.push(mail);
    },
  });
}

describe("add an email (R33)", () => {
  it("makes a new random token and stores only its sha-256 hash", () => {
    const first = newEmailToken();
    const second = newEmailToken();
    expect(first.token).not.toBe(second.token);
    expect(first.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(first.hash).toBe(hashEmailToken(first.token));
    expect(first.hash).not.toContain(first.token);
  });

  it("links to the add-email page with the token", () => {
    expect(addEmailLink("http://127.0.0.1:3000", "abc_-1")).toBe(
      "http://127.0.0.1:3000/add-email?token=abc_-1",
    );
  });

  it("sends the link only for a new address, with the same answer for a taken one", async () => {
    const calls: unknown[][] = [];
    const sent: Mail[] = [];
    expect(await ask(fakeClient("created", calls), " New@Example.com ", sent)).toBe("sent");
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("new@example.com");
    const token = new URL(sent[0].text.match(/http\S+/)?.[0] ?? "").searchParams.get("token");
    expect(calls).toEqual([
      [
        "member_request_email",
        {
          p_person_id: "20000000-0000-4000-8000-000000000001",
          p_address: "new@example.com",
          p_token_hash: hashEmailToken(token ?? ""),
        },
      ],
    ]);

    expect(await ask(fakeClient("taken"), "taken@example.com", sent)).toBe("sent");
    expect(sent).toHaveLength(1);
  });

  it("refuses a wrong address without asking the database, and passes on too many", async () => {
    const calls: unknown[][] = [];
    const sent: Mail[] = [];
    expect(await ask(fakeClient("created", calls), "not an address", sent)).toBe("invalid");
    expect(calls).toEqual([]);
    expect(await ask(fakeClient("too_many"), "many@example.com", sent)).toBe("too_many");
    expect(sent).toEqual([]);
  });

  it("does not send to an address the mail host would bounce", async () => {
    const sent: Mail[] = [];
    expect(await ask(fakeClient("created"), "new@example.com", sent, false)).toBe("sent");
    expect(sent).toEqual([]);
  });

  it("confirms by the hash, and refuses an empty token", async () => {
    const calls: unknown[][] = [];
    expect(await confirmAddEmail(fakeClient("added", calls), "token")).toBe("added");
    expect(calls).toEqual([["confirm_email", { p_token_hash: hashEmailToken("token") }]]);
    expect(await confirmAddEmail(fakeClient("invalid"), "token")).toBe("invalid");
    expect(await confirmAddEmail(fakeClient("added"), "")).toBe("invalid");
  });

  it("says the link is valid for 24 hours, and never whether the address is taken", () => {
    const message = addEmailEmail("Synthetic", "http://127.0.0.1:3000/add-email?token=t");
    expect(message.body).toContain("Dear Synthetic,");
    expect(message.body).toContain("within 24 hours");
    expect(message.body).toContain("http://127.0.0.1:3000/add-email?token=t");
    expect(addEmailRequestedMessage).toContain("If this address can be added");
  });
});
