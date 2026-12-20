import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Shared by the end-to-end tests (docs/test-cases.md, Manual cases). They
// run only on the local stack: the app on 127.0.0.1:3000, Supabase on 54321
// and the Mailpit catcher on 54324. Sign-in links are read from Mailpit,
// exactly as a person would open them from their inbox.

// The same .env.local the app reads. Variables already set win.
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

export const mailpitUrl = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:54324";

// The seed admin (supabase/seed.sql). Synthetic, on a reserved domain.
export const adminEmail = "synthetic.person.01@example.com";
export const adminState = "e2e/.auth/admin.json";

// Every address is new for each run, so a run needs no reset first.
// example.com never leaves the machine: the app sends sign-in links to it
// only when SMTP points at the local catcher.
export function newAddress(label: string): string {
  return `e2e.${label}.${randomUUID().slice(0, 8)}@example.com`;
}

let secret: SupabaseClient | null = null;

export function db(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY for the local stack");
  }
  if (!url.includes("127.0.0.1") && !url.includes("localhost")) {
    throw new Error("The end-to-end tests run only on the local Supabase stack");
  }
  secret ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return secret;
}

export async function personIdOf(address: string): Promise<string> {
  const { data, error } = await db().from("emails").select("person_id").eq("address", address).single();
  if (error) {
    throw error;
  }
  return data.person_id as string;
}

export type OutboxRow = { template: string; subject: string | null; body: string };

export async function outboxFor(address: string): Promise<OutboxRow[]> {
  const { data, error } = await db()
    .from("outbox")
    .select("template, subject, body")
    .eq("to_address", address)
    .order("created_at", { ascending: true });
  if (error) {
    throw error;
  }
  return data as OutboxRow[];
}

export async function expectOutbox(address: string, template: string): Promise<OutboxRow> {
  await expect
    .poll(async () => (await outboxFor(address)).map((row) => row.template), {
      message: `outbox email "${template}" to the test address`,
    })
    .toContain(template);
  const rows = await outboxFor(address);
  return rows.filter((row) => row.template === template).at(-1) as OutboxRow;
}

type MailpitSummary = { ID: string; Created: string };

async function mailpitMessages(address: string): Promise<MailpitSummary[]> {
  const url = new URL("/api/v1/search", mailpitUrl);
  url.searchParams.set("query", `to:"${address}"`);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Mailpit answered ${response.status}`);
  }
  const body = (await response.json()) as { messages?: MailpitSummary[] };
  return body.messages ?? [];
}

export async function mailCount(address: string): Promise<number> {
  return (await mailpitMessages(address)).length;
}

// Waits for a mail newer than `after` and returns the first link in it that
// contains `path`.
export async function linkFromMail(address: string, path: string, after: number): Promise<string> {
  let link = "";
  await expect
    .poll(
      async () => {
        const fresh = (await mailpitMessages(address)).filter(
          (message) => new Date(message.Created).getTime() >= after - 1000,
        );
        for (const message of fresh) {
          const response = await fetch(new URL(`/api/v1/message/${message.ID}`, mailpitUrl));
          const body = (await response.json()) as { Text?: string };
          const found = (body.Text ?? "").match(/https?:\/\/\S+/g)?.find((url) => url.includes(path));
          if (found) {
            link = found;
            return true;
          }
        }
        return false;
      },
      { message: `a mail with a ${path} link`, timeout: 30_000 },
    )
    .toBe(true);
  return link;
}

// Asks for a sign-in link on the sign-in page, opens it from Mailpit and
// presses "Sign in": opening the link alone signs nobody in (R45).
export async function signIn(page: Page, address: string): Promise<void> {
  const asked = Date.now();
  await page.goto("/sign-in");
  await page.getByLabel("Email", { exact: true }).fill(address);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByText("sign-in link", { exact: false }).last()).toBeVisible();
  const link = await linkFromMail(address, "/sign-in/confirm", asked);
  await page.goto(link);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/sign-in/);
}

export type Applicant = {
  firstName: string;
  surname: string;
  email: string;
  city?: string;
  country?: string;
  birthDay?: string;
  birthMonth?: string;
  whatsapp?: string;
  localGroups?: string;
  linkedinUrl?: string;
  // A BEST alumnus unless false; a non-alumnus says how they are connected.
  bestAlumnus?: boolean;
  connectionNote?: string;
};

export function applicant(label: string): Applicant {
  return {
    firstName: "Synthetic",
    surname: `Tester ${label.toUpperCase()}`,
    email: newAddress(label),
    city: "Valencia",
    country: "Spain",
    birthDay: "12",
    birthMonth: "5",
    whatsapp: "+34 600 000 042",
    localGroups: "Lisbon",
    linkedinUrl: "https://www.linkedin.com/in/synthetic-tester",
  };
}

export async function fillApplication(page: Page, person: Applicant): Promise<void> {
  // R47 allows 5 forms an hour from one connection; every test applies from
  // this machine, so the local counter starts empty for each form.
  const cleared = await db().from("apply_form_tries").delete().gte("tried_at", "1970-01-01");
  if (cleared.error) {
    throw cleared.error;
  }
  await page.goto("/apply");
  await page.getByLabel("First name", { exact: true }).fill(person.firstName);
  await page.getByLabel("Surname", { exact: true }).fill(person.surname);
  await page.getByLabel("City you live in", { exact: true }).fill(person.city ?? "");
  await page.getByLabel("Country you live in", { exact: true }).fill(person.country ?? "");
  await page.getByLabel("Day", { exact: true }).fill(person.birthDay ?? "");
  if (person.birthMonth) {
    await page.locator('select[name="birthMonth"]').selectOption(person.birthMonth);
  }
  await page.getByLabel("Email", { exact: true }).fill(person.email);
  await page.getByLabel("WhatsApp number", { exact: true }).fill(person.whatsapp ?? "");
  await page.getByRole("radio", { name: person.bestAlumnus === false ? "No" : "Yes" }).check();
  if (person.connectionNote) {
    await page.getByLabel("How are you connected to BEST or BAN?", { exact: true }).fill(person.connectionNote);
  }
  await page.getByLabel("Local BEST group(s) where you were active", { exact: true }).fill(person.localGroups ?? "");
  await page.getByLabel("LinkedIn profile URL (optional)", { exact: true }).fill(person.linkedinUrl ?? "");
  await page.getByLabel("Comments (optional)", { exact: true }).fill("Synthetic end-to-end test.");
  await page.locator('input[name="consent"]').check();
  await page.locator('input[name="agreement"]').check();
}

export const thankYou = "Thank you, an admin will review your application.";

export async function apply(page: Page, person: Applicant): Promise<void> {
  await fillApplication(page, person);
  await page.getByRole("button", { name: "Send application" }).click();
  await expect(page).toHaveURL(/\/apply\/received$/);
}

// The admin page holds one card per waiting application.
export function applicationCard(page: Page, address: string) {
  return page.locator("article", { hasText: address });
}

export async function accept(page: Page, address: string): Promise<void> {
  await page.goto("/admin");
  await applicationCard(page, address).getByRole("button", { name: "Accept" }).click();
  await expect(applicationCard(page, address)).toHaveCount(0);
}

export async function reject(page: Page, address: string, reason: string): Promise<void> {
  await page.goto("/admin");
  const card = applicationCard(page, address);
  // Reject opens first to ask for the reason (step 5 of the mock-up merge).
  await card.locator("summary", { hasText: "Reject" }).click();
  await card.getByLabel(/Reason for rejecting/).fill(reason);
  await card.getByRole("button", { name: "Reject" }).click();
  await expect(applicationCard(page, address)).toHaveCount(0);
}

export function isoDate(daysFromToday: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysFromToday);
  return date.toISOString().slice(0, 10);
}

// Add a member who never applied (R6), as an admin. Returns the person ID.
// Used where a case needs an active member and doesn't test the payment.
export async function fillAddMember(page: Page, person: Applicant): Promise<void> {
  await page.goto("/admin/members/new");
  await page.getByLabel("First name", { exact: true }).fill(person.firstName);
  await page.getByLabel("Surname", { exact: true }).fill(person.surname);
  await page.getByLabel("City you live in", { exact: true }).fill(person.city ?? "Valencia");
  await page.getByLabel("Country you live in", { exact: true }).fill(person.country ?? "Spain");
  await page.getByLabel("Day", { exact: true }).fill(person.birthDay ?? "12");
  await page.locator('select[name="birthMonth"]').selectOption(person.birthMonth ?? "5");
  await page.getByLabel("Email", { exact: true }).fill(person.email);
  await page.getByRole("radio", { name: "Yes" }).check();
  await page.getByLabel("End date", { exact: true }).fill(isoDate(365));
  await page.getByLabel("Note", { exact: true }).fill("Synthetic end-to-end member, paid by bank transfer.");
}

export async function addMember(page: Page, person: Applicant): Promise<string> {
  await fillAddMember(page, person);
  await page.locator('input[name="consent"]').check();
  await page.getByRole("button", { name: "Add the member" }).click();
  await page.waitForURL(/\/admin\/members\/[0-9a-f-]{36}\?saved=add$/);
  await expect(page.getByText("The member is added.")).toBeVisible();
  return personIdOf(person.email);
}

// R33: a signed-in member adds an address in My Account and opens the link
// that arrives at it. Returns the link, so a case can open it again.
export async function addSecondEmail(page: Page, address: string): Promise<string> {
  const asked = Date.now();
  await page.goto("/members/account/login");
  await page.getByLabel("Add an email", { exact: true }).fill(address);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page).toHaveURL(/saved=add_email/);
  const link = await linkFromMail(address, "/add-email", asked);
  await page.goto(link);
  await page.getByRole("button", { name: "Add this email" }).click();
  await expect(page.getByText("The email is added to your account.")).toBeVisible();
  return link;
}

// The page answers the same for every address; this checks that no new
// sign-in link reached Mailpit for it within a few seconds.
export async function expectNoSignInLink(page: Page, address: string): Promise<void> {
  const before = await signInLinkCount(address);
  await page.goto("/sign-in");
  await page.getByLabel("Email", { exact: true }).fill(address);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByText("If this email can sign in, a link is on its way.")).toBeVisible();
  await page.waitForTimeout(5_000);
  expect(await signInLinkCount(address)).toBe(before);
}

async function signInLinkCount(address: string): Promise<number> {
  let count = 0;
  for (const message of await mailpitMessages(address)) {
    const response = await fetch(new URL(`/api/v1/message/${message.ID}`, mailpitUrl));
    const body = (await response.json()) as { Text?: string };
    if ((body.Text ?? "").includes("/sign-in/confirm")) {
      count += 1;
    }
  }
  return count;
}
