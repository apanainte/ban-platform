import { existsSync } from "node:fs";
import { expect, test as setup } from "@playwright/test";
import { adminEmail, adminState, signIn } from "./helpers";

// The seed admin signs in once, through a real link from Mailpit, and every
// case reuses that session. Links are limited to one a minute and five an
// hour per address (R9a), so a local re-run keeps a session that still works.
setup("the seed admin signs in", async ({ browser }) => {
  if (existsSync(adminState)) {
    const context = await browser.newContext({ storageState: adminState });
    const page = await context.newPage();
    await page.goto("/admin");
    // The admin menu shows only to a signed-in admin.
    const stillSignedIn = await page
      .getByRole("navigation", { name: "Admin" })
      .waitFor({ timeout: 10_000 })
      .then(
        () => true,
        () => false,
      );
    await context.close();
    if (stillSignedIn) {
      return;
    }
  }
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, adminEmail);
  await expect(page).toHaveURL(/\/admin$/);
  await context.storageState({ path: adminState });
  await context.close();
});
