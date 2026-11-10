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
        command:
          process.env.PLAYWRIGHT_PRODUCTION === "true"
            ? "npm run start -- --hostname 127.0.0.1"
            : "npm run dev -- --hostname 127.0.0.1",
        url: "http://127.0.0.1:3000/api/health",
        reuseExistingServer: !process.env.CI,
      },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    {
      name: "mobile-webkit",
      testMatch: [
        "**/mobile.spec.ts",
        "**/navigation.spec.ts",
        "**/language.spec.ts",
        "**/pwa.spec.ts",
      ],
      use: {
        browserName: "webkit",
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 3,
      },
    },
  ],
});
