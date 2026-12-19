import { readFileSync } from "node:fs";
import { expect, test } from "./fixtures";
import { addMember, applicant, expectNoSignInLink, signIn } from "./helpers";

// MT-07 (R13). The member is added by an admin (a bank transfer), so the
// case needs no Stripe key; deleting with a Stripe renewal is in m4-my-data.db.test.ts.
test("MT-07: a member downloads their data, then deletes the account", async ({ page, admin }) => {
  const member = applicant("mt07");
  const personId = await addMember(admin, member);
  await signIn(page, member.email);

  // My data is the "Login, email and data" tab of My Account; the old
  // address still leads there.
  await page.goto("/members/my-data");
  await expect(page).toHaveURL(/\/members\/account\/login$/);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download my data" }).click(),
  ]);
  const data = readFileSync(await download.path(), "utf8");
  expect(() => JSON.parse(data)).not.toThrow();
  for (const value of [member.email, member.surname, "Valencia", "Spain"]) {
    expect(data).toContain(value);
  }
  expect(data).toMatch(/"birth_?[dD]ay"\s*:\s*12/);

  // Before deleting, the page says what stays on "to remove".
  await expect(page.getByText(/keeps your primary email for each mailing list group you are in/)).toBeVisible();
  await page.getByLabel("I understand this cannot be undone").check();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/account-deleted$/);
  await expect(page.getByRole("heading", { name: "Your account is deleted." })).toBeVisible();

  await expectNoSignInLink(page, member.email);

  await admin.goto(`/admin/members/${personId}`);
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText("Deleted member");
});
