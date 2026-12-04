import { defineConfig, devices } from "@playwright/test";

// Global setup starts Postgres and the dashboard on a free port, and sets
// WEB_URL before the workers (which read this file again) start.
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  timeout: 30_000,
  forbidOnly: Boolean(process.env["CI"]),
  reporter: process.env["CI"] ? "github" : "list",
  use: {
    ...devices["Desktop Chrome"],
    ...(process.env["WEB_URL"] === undefined
      ? {}
      : { baseURL: process.env["WEB_URL"] }),
  },
});
