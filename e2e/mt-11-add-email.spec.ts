import { expect, test } from "./fixtures";
import { addMember, applicant, expectNoSignInLink, linkFromMail, newAddress, signIn } from "./helpers";

// MT-11 (R33).
test("MT-11: a new email signs in only after its link, which works once", async ({ page, admin, browser }) => {
  const member = applicant("mt11");
  await addMember(admin, member);
  await signIn(page, member.email);

  const second = newAddress("mt11-second");
  const asked = Date.now();
  await page.goto("/members/account/login");
  await page.getByLabel("Add an email", { exact: true }).fill(second);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page).toHaveURL(/saved=add_email/);
  const answer = await page.locator("main p.notice").textContent();
  expect(answer).toContain("If this address can be added, we sent a link to it.");

  // Before the link is opened, the new address can't sign in.
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await expectNoSignInLink(otherPage, second);

  const link = await linkFromMail(second, "/add-email", asked);
  await otherPage.goto(link);
  await otherPage.getByRole("button", { name: "Add this email" }).click();
  await expect(otherPage.getByText("The email is added to your account.")).toBeVisible();

  // After the link: it signs in.
  await signIn(otherPage, second);
  await expect(otherPage).toHaveURL(/\/members$/);

  // A second opening is refused.
  await otherPage.goto(link);
  await otherPage.getByRole("button", { name: "Add this email" }).click();
  await expect(otherPage.getByText("This link no longer works.")).toBeVisible();
  await other.close();

  // Another person's address gets the same answer as a new one.
  await page.goto("/members/account/login");
  await page.getByLabel("Add an email", { exact: true }).fill("synthetic.person.02@example.com");
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page).toHaveURL(/saved=add_email/);
  await expect(page.locator("main p.notice")).toHaveText(answer ?? "");
});
