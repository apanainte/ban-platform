import { expect, test } from "./fixtures";
import { applicant, apply, applicationCard, outboxFor, thankYou } from "./helpers";

// MT-02 (R3).
test("MT-02: applying again with the same address shows the same page", async ({ page, admin }) => {
  const person = applicant("mt02");
  await apply(page, person);
  await apply(page, { ...person, surname: "Tester Again" });
  await expect(page.getByText(thankYou)).toBeVisible();

  await expect
    .poll(async () => (await outboxFor(person.email)).map((row) => row.template))
    .toEqual(["application_received", "already_applied"]);
  const [, again] = await outboxFor(person.email);
  expect(again?.body).toContain("under review");

  await admin.goto("/admin");
  await expect(applicationCard(admin, person.email)).toHaveCount(1);
});
