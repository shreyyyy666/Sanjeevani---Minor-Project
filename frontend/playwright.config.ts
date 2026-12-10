import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      // Stand-in for the CRM webhook, so the pilot form's success path runs.
      command: "node e2e/webhook-stub.mjs",
      url: "http://127.0.0.1:3199",
      reuseExistingServer: !process.env.CI,
    },
    {
      // The production build. Backend calls are mocked per test, or hit a
      // closed port to exercise the failure path.
      command: `npx next start -p ${PORT}`,
      url: `http://127.0.0.1:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { BACKEND_URL: "http://127.0.0.1:9", PILOT_WEBHOOK_URL: "http://127.0.0.1:3199/hook" },
    },
  ],
});
