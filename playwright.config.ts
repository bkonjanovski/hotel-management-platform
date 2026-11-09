import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const external = process.env.E2E_BASE_URL;
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  use: {
    baseURL: external || "http://127.0.0.1:3000",
    trace: process.env.E2E_EMAIL ? "off" : "retain-on-failure",
  },
  webServer: external
    ? undefined
    : {
        command: "npm run dev -- --hostname 127.0.0.1",
        url: "http://127.0.0.1:3000/api/health",
        reuseExistingServer: !process.env.CI,
      },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
