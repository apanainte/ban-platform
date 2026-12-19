import { expect, test } from "./fixtures";
import { applicant, db, fillAddMember, isoDate } from "./helpers";

// MT-09 (R6, R26, R28, R31).
test("MT-09: Add member needs consent; name and payment show on the member page and in Audit", async ({
  admin,
}) => {
  const urls: string[] = [];
  admin.on("framenavigated", (frame) => {
    if (frame === admin.mainFrame()) {
      urls.push(frame.url());
    }
  });
  const person = applicant("mt09");
  await fillAddMember(admin, person);

  // Without the box: the browser stops it, and so does the server.
  const consent = admin.locator('input[name="consent"]');
  await admin.getByRole("button", { name: "Add the member" }).click();
  expect(await consent.evaluate((input: HTMLInputElement) => input.validity.valueMissing)).toBe(true);
  await consent.evaluate((input: HTMLInputElement) => input.removeAttribute("required"));
  await admin.getByRole("button", { name: "Add the member" }).click();
  await expect(admin.getByText("The member could not be added.")).toBeVisible();
  const { count } = await db().from("emails").select("id", { count: "exact", head: true }).eq("address", person.email);
  expect(count).toBe(0);

  // With the box.
  await fillAddMember(admin, person);
  await admin.locator('input[name="consent"]').check();
  await admin.getByRole("button", { name: "Add the member" }).click();
  await admin.waitForURL(/\/admin\/members\/[0-9a-f-]{36}\?saved=add$/);
  await expect(admin.getByText("The member is added.")).toBeVisible();
  const memberUrl = admin.url().split("?")[0] ?? "";

  // Correct the surname.
  const nameForm = admin.locator("form", { has: admin.getByRole("button", { name: "Save the name" }) });
  await nameForm.getByLabel("Surname", { exact: true }).fill("Tester Corrected");
  await admin.getByRole("button", { name: "Save the name" }).click();
  await expect(admin.getByText("The name is saved.")).toBeVisible();
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText("Synthetic Tester Corrected");

  // No payment form on the Profile tab; record a bank transfer on the Payments tab.
  await expect(admin.getByRole("button", { name: "Record the payment" })).toHaveCount(0);
  await expect(admin.getByLabel("Amount")).toHaveCount(0);
  await admin.getByRole("navigation", { name: "Member" }).getByRole("link", { name: "Payments" }).click();
  await admin.getByLabel("Amount", { exact: true }).fill("10");
  await admin.getByLabel("Date paid", { exact: true }).fill(isoDate(0));
  await admin.getByLabel("Bank reference", { exact: true }).fill("SYNTHETIC-REF-09");
  await admin.getByLabel("Membership end date", { exact: true }).fill(isoDate(400));
  await admin.locator("form", { has: admin.getByRole("button", { name: "Record the payment" }) })
    .getByLabel("Note", { exact: true })
    .fill("Synthetic bank transfer.");
  await admin.getByRole("button", { name: "Record the payment" }).click();
  await expect(admin.getByText("The payment is recorded.")).toBeVisible();

  await admin.goto(`${memberUrl}/payments`);
  await expect(admin.locator("table").first()).toContainText("10");
  await expect(admin.locator("table").first()).toContainText(/Bank transfer/i);

  await admin.goto("/admin/activity/audit");
  const rows = admin.locator("tbody tr", { hasText: "Synthetic Tester Corrected" });
  await expect(rows.filter({ hasText: /name/i })).not.toHaveCount(0);
  await expect(rows.filter({ hasText: /payment/i })).not.toHaveCount(0);

  // No email address in any admin URL.
  expect(urls.length).toBeGreaterThan(3);
  for (const url of urls) {
    expect(decodeURIComponent(url)).not.toContain("@");
  }
});
