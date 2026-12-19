import { defineConfig, devices } from "@playwright/test";

// End-to-end tests of the manual cases (docs/test-cases.md). They run on
// demand only, never on a push or a pull request (docs/ADR.md, ADR-024):
// `npm run test:e2e` on the local stack, or the "End-to-end tests" workflow
// started by hand in GitHub Actions.
//
// The app must be built with the local stack's settings in .env.local
// (Supabase on 127.0.0.1, SMTP_HOST=127.0.0.1, SMTP_PORT=54325).
const baseURL = "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.(spec|setup)\.ts$/,
  // The cases share one database and the seed admin, so they run one at a time.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: process.env.E2E_CHROMIUM_PATH
      ? { executablePath: process.env.E2E_CHROMIUM_PATH }
      : {},
  },
  projects: [
    { name: "setup", testMatch: /admin\.setup\.ts$/ },
    {
      name: "cases",
      testMatch: /.*\.spec\.ts$/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run build && npm run start -- --hostname 127.0.0.1 --port 3000",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
