import { expect, test } from "./fixtures";
import { addMember, addSecondEmail, applicant, newAddress, signIn } from "./helpers";

// MT-06 (R10, R11, R12, R32). The second email comes from the MT-11 flow.
test("MT-06: a member edits My Account, removes an email, changes a list and opens the invite", async ({
  page,
  admin,
}) => {
  const member = applicant("mt06");
  await addMember(admin, member);
  await signIn(page, member.email);
  const second = newAddress("mt06-second");
  await addSecondEmail(page, second);

  // Every field, saved and still shown after a reload.
  await page.goto("/members");
  await page.getByRole("link", { name: member.firstName }).click();
  await expect(page).toHaveURL(/\/members\/account$/);
  const values: Record<string, string> = {
    "First name": "Edited",
    Surname: "Tester Changed",
    "WhatsApp number": "+34 600 000 043",
    "Local BEST group(s)": "Athens, Lisbon",
    "City you live in": "Porto",
    "Country you live in": "Portugal",
    Day: "3",
    "LinkedIn profile (optional)": "https://www.linkedin.com/in/synthetic-edited",
    "BEST Private Area link (optional)": "https://example.com/private-area/synthetic",
  };
  for (const [label, value] of Object.entries(values)) {
    await page.getByLabel(label, { exact: true }).fill(value);
  }
  await page.locator('select[name="birthMonth"]').selectOption("11");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Your account is saved.")).toBeVisible();
  await page.reload();
  for (const [label, value] of Object.entries(values)) {
    const shown = label === "WhatsApp number" ? "+34600000043" : value;
    await expect(page.getByLabel(label, { exact: true })).toHaveValue(shown);
  }
  await expect(page.locator('select[name="birthMonth"]')).toHaveValue("11");

  // The second email goes; the one signed in with has no Remove button.
  // Emails are on the "Login, email and data" tab.
  await page.getByRole("navigation", { name: "My Account" }).getByRole("link", { name: "Login, email and data" }).click();
  await expect(page).toHaveURL(/\/members\/account\/login$/);
  const emails = page.locator("main ul li");
  await emails.filter({ hasText: second }).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("The email is removed.")).toBeVisible();
  await expect(emails.filter({ hasText: second })).toHaveCount(0);
  await expect(
    emails.filter({ hasText: member.email }).getByRole("button", { name: "Remove" }),
  ).toHaveCount(0);

  // A list off and on (or on and off), and the choice is kept. The lists
  // are a card on the home page; the old address leads there.
  await page.goto("/members/lists");
  await expect(page).toHaveURL(/\/members(#lists)?$/);
  const row = page.locator("#lists li").first();
  const state = row.locator(".chip");
  const before = ((await state.textContent()) ?? "").trim() === "On" ? "On" : "Off";
  const after = before === "On" ? "Off" : "On";
  await row.getByRole("button").click();
  await expect(page.getByText("Your choice is saved.")).toBeVisible();
  await expect(state).toHaveText(after);
  await page.reload();
  await expect(state).toHaveText(after);
  await row.getByRole("button").click();
  await expect(state).toHaveText(before);

  // The invite opens (WHATSAPP_INVITE_URL; the outside page is not loaded).
  await page.route("https://chat.whatsapp.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Invite</h1>" }),
  );
  await page.goto("/members");
  await page
    .locator("#whatsapp")
    .getByRole("button", { name: "Join the WhatsApp community" })
    .click();
  await page.waitForURL(/^https:\/\/chat\.whatsapp\.com\//);

  // The admin sees the person under WhatsApp "to add".
  await admin.goto("/admin/dashboard");
  const whatsapp = admin.locator("article", { has: admin.getByRole("heading", { name: /WhatsApp/ }) });
  await expect(whatsapp.locator("table").first()).toContainText("Edited Tester Changed");
});
