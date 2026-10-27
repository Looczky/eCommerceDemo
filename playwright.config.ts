import { defineConfig, devices } from "@playwright/test";
import { requireTestDatabaseUrl } from "./tests/setup/test-database";

const testDatabaseUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
if (!process.env.E2E_ADMIN_USERNAME || !process.env.E2E_ADMIN_PASSWORD || !process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD_HASH) {
  throw new Error("Playwright requires isolated admin credentials from scripts/run-admin-validation.ts.");
}

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  // Browser scenarios share seeded test inventory; tab/request races are
  // exercised explicitly within individual tests rather than between files.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: "http://127.0.0.1:3100", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      DATABASE_URL: testDatabaseUrl,
      APP_ORIGIN: "http://127.0.0.1:3100",
      ADMIN_USERNAME: process.env.ADMIN_USERNAME,
      ADMIN_PASSWORD_HASH: process.env.ADMIN_PASSWORD_HASH,
    },
  },
});
