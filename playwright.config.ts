import fs from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const loadEnvFile = (
  process as unknown as { loadEnvFile?: (filePath?: string) => void }
).loadEnvFile;
if (loadEnvFile) {
  const localEnv = path.resolve(__dirname, "apps/web/.env.local");
  const exampleEnv = path.resolve(__dirname, ".env.example");
  if (fs.existsSync(localEnv)) {
    loadEnvFile(localEnv);
  } else if (fs.existsSync(exampleEnv)) {
    loadEnvFile(exampleEnv);
  }
}

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? process.env.NEXT_PUBLIC_APP_URL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] },
    },
  ],
});
