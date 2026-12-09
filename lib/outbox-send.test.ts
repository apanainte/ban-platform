import { describe, expect, it } from "vitest";
import {
  deliverPending,
  describeSendError,
  isUndeliverable,
  maxPendingAgeMs,
  readMailConfig,
  readSignInMailConfig,
  type Delivery,
  type OutboxStore,
  type PendingEmail,
} from "./outbox-send";

const now = new Date("2026-12-09T12:00:00Z");

function email(id: string, toAddress: string, ageMs = 1000): PendingEmail {
  return {
    id,
    toAddress,
    subject: `Subject ${id}`,
    body: `Body ${id}`,
    createdAt: new Date(now.getTime() - ageMs),
  };
}

function memoryStore(rows: PendingEmail[], taken: string[] = []) {
  const state = new Map<string, string>(rows.map((row) => [row.id, "pending"]));
  for (const id of taken) {
    state.set(id, "sending");
  }
  const store: OutboxStore = {
    async listPending(limit) {
      return rows.slice(0, limit);
    },
    async claim(id) {
      if (state.get(id) !== "pending") {
        return false;
      }
      state.set(id, "sending");
      return true;
    },
    async finish(id, delivery: Delivery) {
      state.set(id, delivery);
    },
  };
  return { store, state };
}

describe("readMailConfig", () => {
  const full = {
    SEND_EMAILS: "true",
    SMTP_HOST: "smtp.example.com",
    SMTP_PORT: "587",
    SMTP_USER: "sender@example.com",
    SMTP_PASSWORD: "app-password",
    EMAIL_FROM: "BAN members (test) <sender@example.com>",
  };

  it("is off unless SEND_EMAILS is true", () => {
    expect(readMailConfig({ ...full, SEND_EMAILS: undefined })).toBeNull();
    expect(readMailConfig({ ...full, SEND_EMAILS: "yes" })).toBeNull();
  });

  it("is off without a host, a port or a sender", () => {
    expect(readMailConfig({ ...full, SMTP_HOST: "" })).toBeNull();
    expect(readMailConfig({ ...full, SMTP_PORT: "abc" })).toBeNull();
    expect(readMailConfig({ ...full, EMAIL_FROM: undefined })).toBeNull();
  });

  it("trims a pasted password", () => {
    expect(readMailConfig({ ...full, SMTP_PASSWORD: " app-password\n" })?.password).toBe(
      "app-password",
    );
  });

  it("reads sign-in SMTP without SEND_EMAILS", () => {
    const withoutFlag = { ...full, SEND_EMAILS: undefined };
    expect(readSignInMailConfig(withoutFlag)).toEqual(readMailConfig(full));
    expect(readSignInMailConfig({ ...full, SEND_EMAILS: "false" })).toEqual(readMailConfig(full));
    expect(readSignInMailConfig({ ...withoutFlag, SMTP_HOST: "" })).toBeNull();
  });

  it("reads the settings, with a login optional for the local mail catcher", () => {
    expect(readMailConfig(full)).toEqual({
      host: "smtp.example.com",
      port: 587,
      user: "sender@example.com",
      password: "app-password",
      from: "BAN members (test) <sender@example.com>",
    });
    expect(
      readMailConfig({ ...full, SMTP_USER: undefined, SMTP_PASSWORD: undefined }),
    ).toMatchObject({ user: null, password: null });
  });
});

describe("isUndeliverable", () => {
  it("refuses the reserved domains of synthetic people", () => {
    expect(isUndeliverable("ana@example.com")).toBe(true);
    expect(isUndeliverable("ana@mail.EXAMPLE.org")).toBe(true);
    expect(isUndeliverable("x@users.invalid")).toBe(true);
    expect(isUndeliverable("x@host.test")).toBe(true);
  });

  it("allows real domains", () => {
    expect(isUndeliverable("someone+pay@gmail.com")).toBe(false);
    expect(isUndeliverable("x@notexample.com")).toBe(false);
  });
});

describe("deliverPending", () => {
  it("sends pending emails and records each result", async () => {
    const rows = [
      email("1", "applicant@gmail.com"),
      email("2", "synthetic@example.com"),
      email("3", "old@gmail.com", maxPendingAgeMs + 1),
      email("4", "broken@gmail.com"),
    ];
    const { store, state } = memoryStore(rows);
    const sent: string[] = [];
    const logged: string[] = [];
    const counts = await deliverPending(
      store,
      {
        async send(message) {
          if (message.to === "broken@gmail.com") {
            throw new Error("smtp down");
          }
          sent.push(`${message.from}|${message.to}|${message.subject}|${message.text}`);
        },
      },
      "BAN <sender@gmail.com>",
      () => now,
      (message) => logged.push(message),
    );

    expect(logged).toEqual(["outbox send failed: Error"]);
    expect(sent).toEqual(["BAN <sender@gmail.com>|applicant@gmail.com|Subject 1|Body 1"]);
    expect(counts).toEqual({ sent: 1, failed: 1, skipped: 2 });
    expect(Object.fromEntries(state)).toEqual({
      "1": "sent",
      "2": "skipped",
      "3": "skipped",
      "4": "failed",
    });
  });

  it("never sends a row another server already claimed", async () => {
    const { store, state } = memoryStore([email("1", "applicant@gmail.com")], ["1"]);
    let calls = 0;
    await deliverPending(
      store,
      {
        async send() {
          calls += 1;
        },
      },
      "from",
      () => now,
    );
    expect(calls).toBe(0);
    expect(state.get("1")).toBe("sending");
  });
});

describe("describeSendError", () => {
  it("keeps only the SMTP codes", () => {
    const error = Object.assign(new Error("Invalid login: 535 secret detail"), {
      code: "EAUTH",
      responseCode: 535,
      command: "AUTH PLAIN dGVzdA==",
    });
    expect(describeSendError(error)).toBe("Error code=EAUTH responseCode=535 command=AUTH");
  });

  it("copes with anything thrown", () => {
    expect(describeSendError("boom")).toBe("unknown error");
  });
});
