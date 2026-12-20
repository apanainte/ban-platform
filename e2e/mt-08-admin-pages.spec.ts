import { expect, test } from "./fixtures";

// MT-08 (R16, R17, R20, R29, R30, R46).
test("MT-08: admin menu, dashboard counts, members list and the CSV", async ({ admin }) => {
  const menu = admin.getByRole("navigation", { name: "Admin" });
  const filters = admin.getByRole("navigation", { name: "Filter by state" });
  const pages = [
    [/^Dashboard$/, /\/admin\/dashboard$/],
    [/^Applications( \d+ to review)?$/, /\/admin$/],
    [/^Members$/, /\/admin\/members$/],
    [/^Posts$/, /\/admin\/posts$/],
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
    const chip = filters.locator('[aria-current="page"]');
    await expect(chip).toHaveAttribute("href", new RegExp(`state=${state}`));
    await expect(chip.locator(".count")).toHaveText(String(count));
    await expect(admin.getByText(new RegExp(`^${count} (person|people)`))).toBeVisible();
  }
  await admin.goto("/admin/dashboard");
  await expect(admin.getByRole("heading", { name: "Income in the last 12 months" })).toBeVisible();
  await expect(admin.locator("li.stat").first()).toContainText(/€[\d,]+\.\d{2} from \d+ payments?/);
  await admin.getByRole("link", { name: /^Applications to review: \d+$/ }).click();
  await expect(admin).toHaveURL(/\/admin$/);

  // Filter by each state chip, with the board words: the list shows the
  // chip's number, and a search keeps the chosen state.
  await admin.goto("/admin/members");
  await expect(filters.getByRole("link")).toHaveCount(8);
  for (let index = 0; index < 8; index += 1) {
    const chip = filters.getByRole("link").nth(index);
    const count = Number(await chip.locator(".count").textContent());
    await chip.click();
    await expect(filters.getByRole("link").nth(index)).toHaveAttribute("aria-current", "page");
    await expect(admin.getByText(new RegExp(`^${count} (person|people)`))).toBeVisible();
  }
  await filters.getByRole("link", { name: /^active/ }).click();
  await admin.getByLabel("Name or email").fill("example.com");
  await admin.getByRole("button", { name: "Show" }).click();
  await expect(admin).toHaveURL(/state=active/);
  const kept = filters.locator('[aria-current="page"]');
  await expect(kept).toHaveAccessibleName(/^active/);
  const keptCount = Number(await kept.locator(".count").textContent());
  await expect(admin.getByText(new RegExp(`^${keptCount} (person|people)`))).toBeVisible();

  // 50 a page, page 2, and a row opens that person's page.
  await admin.goto("/admin/members?state=all");
  await expect(admin.locator("thead th")).toHaveText(["Name", "Emails", "Local groups", "End date", "State"]);
  await expect(admin.locator("tbody tr")).toHaveCount(50);
  await admin.getByRole("link", { name: "Next 50" }).click();
  await expect(admin.getByText(/page 2 of \d+/)).toBeVisible();
  const row = admin.locator("tbody tr").first().getByRole("link");
  const name = (await row.textContent()) ?? "";
  await row.click();
  await expect(admin).toHaveURL(/\/admin\/members\/[0-9a-f-]{36}$/);
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(menu).toBeVisible();
  // The member page and the payments page are two tabs.
  const tabs = admin.getByRole("navigation", { name: "Member" });
  await expect(tabs.getByRole("link", { name: "Profile" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Payments" }).click();
  await expect(admin).toHaveURL(/\/admin\/members\/[0-9a-f-]{36}\/payments$/);
  await expect(tabs.getByRole("link", { name: "Payments" })).toHaveAttribute("aria-current", "page");
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText(name);

  // The active members CSV, with first name and surname.
  const csv = await admin.request.get("/admin/members/active.csv");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const [header, ...rows] = (await csv.text()).trim().split(/\r?\n/);
  expect(header).toBe("first name,surname,email,WhatsApp,local groups,end date");
  expect(rows.length).toBeGreaterThan(0);
});
