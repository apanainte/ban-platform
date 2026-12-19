import { expect, test } from "./fixtures";

// MT-08 (R16, R17, R20, R29, R30).
test("MT-08: admin menu, dashboard counts, members list and the CSV", async ({ admin }) => {
  const menu = admin.getByRole("navigation", { name: "Admin" });
  const pages = [
    [/^Dashboard$/, /\/admin\/dashboard$/],
    [/^Applications( \d+ to review)?$/, /\/admin$/],
    [/^Members$/, /\/admin\/members$/],
    [/^Activity$/, /\/admin\/activity\/outbox$/],
  ] as const;
  await admin.goto("/admin/dashboard");
  for (const [label, url] of pages) {
    const link = menu.getByRole("link", { name: label });
    await link.click();
    await expect(admin).toHaveURL(url);
    await expect(link).toHaveAttribute("aria-current", "page");
  }
  // Activity has two tabs, and the old addresses lead to the new pages.
  await admin.getByRole("navigation", { name: "Activity" }).getByRole("link", { name: "Audit" }).click();
  await expect(admin).toHaveURL(/\/admin\/activity\/audit$/);
  for (const [old, now] of [
    ["/admin/todo", /\/admin\/dashboard/],
    ["/admin/outbox", /\/admin\/activity\/outbox$/],
    ["/admin/audit", /\/admin\/activity\/audit$/],
  ] as const) {
    await admin.goto(old);
    await expect(admin).toHaveURL(now);
  }

  // Each count opens the matching filtered list, with the same number.
  for (const state of ["accepted", "active", "expired", "suspended"]) {
    await admin.goto("/admin/dashboard");
    const link = admin.locator(`a[href="/admin/members?state=${state}"]`);
    const count = Number((await link.textContent())?.match(/(\d+)$/)?.[1]);
    await link.click();
    await expect(admin).toHaveURL(new RegExp(`state=${state}`));
    await expect(admin.getByLabel("State")).toHaveValue(state);
    await expect(admin.getByText(new RegExp(`^${count} (person|people)`))).toBeVisible();
  }
  await admin.goto("/admin/dashboard");
  await admin.getByRole("link", { name: /^Applications to review: \d+$/ }).click();
  await expect(admin).toHaveURL(/\/admin$/);

  // Filter by each state with the board words.
  await admin.goto("/admin/members");
  const states = await admin.getByLabel("State").locator("option").evaluateAll((options) =>
    options.map((option) => (option as HTMLOptionElement).value),
  );
  for (const state of states) {
    await admin.getByLabel("State").selectOption(state);
    await admin.getByRole("button", { name: "Show" }).click();
    await expect(admin).toHaveURL(new RegExp(`state=${state}`));
    await expect(admin.getByText(/^\d+ (person|people)/)).toBeVisible();
  }

  // 50 a page, page 2, and a row opens that person's page.
  await admin.goto("/admin/members?state=all");
  await expect(admin.locator("tbody tr")).toHaveCount(50);
  await admin.getByRole("link", { name: "Next 50" }).click();
  await expect(admin.getByText(/page 2 of \d+/)).toBeVisible();
  const row = admin.locator("tbody tr").first().getByRole("link");
  const name = (await row.textContent()) ?? "";
  await row.click();
  await expect(admin).toHaveURL(/\/admin\/members\/[0-9a-f-]{36}$/);
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(menu).toBeVisible();

  // The active members CSV, with first name and surname.
  const csv = await admin.request.get("/admin/members/active.csv");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const [header, ...rows] = (await csv.text()).trim().split(/\r?\n/);
  expect(header).toBe("first name,surname,email,WhatsApp,local groups,end date");
  expect(rows.length).toBeGreaterThan(0);
});
