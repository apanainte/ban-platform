import { expect, test } from "./fixtures";
import { applicant, apply, expectOutbox, fillApplication, outboxFor, thankYou } from "./helpers";

// MT-01 (R1, R2, R26, R27, R22).
test("MT-01: apply with 29 February; no surname and 31 April are refused", async ({ page }) => {
  const person = { ...applicant("mt01"), birthDay: "29", birthMonth: "2" };
  await apply(page, person);
  await expect(page.getByText(thankYou)).toBeVisible();
  const received = await expectOutbox(person.email, "application_received");
  expect(received.body).toContain(person.firstName);

  // No surname: the browser stops an empty field, and the server refuses
  // one made of spaces.
  const noSurname = applicant("mt01-nosurname");
  await fillApplication(page, { ...noSurname, surname: "" });
  await page.getByRole("button", { name: "Send application" }).click();
  await expect(page).toHaveURL(/\/apply$/);
  expect(await page.getByLabel("Surname").evaluate((input: HTMLInputElement) => input.validity.valueMissing)).toBe(true);
  await page.getByLabel("Surname").fill("   ");
  await page.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByText("Enter your surname.")).toBeVisible();
  await expect(page).toHaveURL(/\/apply$/);

  // 31 April does not exist.
  const april = { ...applicant("mt01-april"), birthDay: "31", birthMonth: "4" };
  await fillApplication(page, april);
  await page.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByText("Enter the day and month of your birthday.")).toBeVisible();
  await expect(page).toHaveURL(/\/apply$/);
  expect(await outboxFor(noSurname.email)).toEqual([]);
  expect(await outboxFor(april.email)).toEqual([]);
});
