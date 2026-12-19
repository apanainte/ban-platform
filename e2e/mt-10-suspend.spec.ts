import { expect, test } from "./fixtures";
import { addMember, applicant, signIn } from "./helpers";

// MT-10 (R18, R19, R21).
test("MT-10: tick, suspend, to remove, reactivate with the same end date, and Audit", async ({
  page,
  admin,
}) => {
  const member = applicant("mt10");
  const personId = await addMember(admin, member);
  const name = `${member.firstName} ${member.surname}`;
  const memberUrl = `/admin/members/${personId}`;

  // Tick the first mailing list group as done.
  await admin.goto(memberUrl);
  const listRow = admin.locator("tbody tr", { has: admin.getByRole("button", { name: "Mark as in the group" }) }).first();
  const listName = ((await listRow.locator("td").first().textContent()) ?? "").trim();
  await listRow.getByRole("button", { name: "Mark as in the group" }).click();
  await expect(admin.getByText("The tick is saved.")).toBeVisible();
  const stateBefore = await admin.locator("dd").first().textContent();

  // Suspend with a reason.
  await admin.getByLabel("Reason", { exact: true }).fill("Synthetic suspension reason");
  await admin.getByRole("button", { name: "Suspend" }).click();
  await expect(admin.getByText("The member is suspended.")).toBeVisible();

  // Signed in, the member sees only the suspended page.
  await signIn(page, member.email);
  await expect(page).toHaveURL(/\/status$/);
  await expect(page.getByText("Your membership is suspended.")).toBeVisible();
  await page.goto("/members");
  await expect(page).toHaveURL(/\/status$/);

  // To do, on the dashboard: under "to remove" for that list.
  await admin.goto("/admin/dashboard");
  const section = admin.locator("article", { has: admin.getByRole("heading", { name: listName, exact: true }) });
  const removeTable = section.locator("h4:has-text('To remove') + p + div table");
  await expect(removeTable).toContainText(name);

  // Reactivate: the same end date comes back.
  await admin.goto(memberUrl);
  await admin.getByLabel("Reason", { exact: true }).fill("Synthetic reactivation reason");
  await admin.getByRole("button", { name: "Reactivate" }).click();
  await expect(admin.getByText("The member is active again.")).toBeVisible();
  await expect(admin.locator("dd").first()).toHaveText(stateBefore ?? "");

  // Audit: the tick, the suspend and the reactivate, by the seed admin, with a time.
  await admin.goto("/admin/activity/audit");
  const rows = admin.locator("tbody tr", { hasText: name });
  for (const action of ["list_added", "suspend", "reactivate"]) {
    const row = rows.filter({ has: admin.getByRole("cell", { name: action, exact: true }) }).first();
    await expect(row).toContainText("Synthetic Person 01");
    await expect(row.locator("td").first()).toHaveText(/\d{4}.*\d{2}:\d{2}/);
  }
});
