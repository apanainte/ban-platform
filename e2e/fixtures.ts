import { test as base, type Page } from "@playwright/test";
import { adminState } from "./helpers";

// `page` is the person under test, signed out at the start. `admin` is a
// second browser with the seed admin's session from admin.setup.ts.
export const test = base.extend<{ admin: Page }>({
  admin: async ({ browser }, provide) => {
    const context = await browser.newContext({ storageState: adminState });
    const page = await context.newPage();
    await provide(page);
    await context.close();
  },
});

export { expect } from "@playwright/test";
