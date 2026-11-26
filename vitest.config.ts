import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";

function loadWorkspaceEnv() {
  const loadEnvFile = (
    process as unknown as { loadEnvFile?: (filePath?: string) => void }
  ).loadEnvFile;
  if (!loadEnvFile) return;

  const localEnv = path.resolve(import.meta.dirname, "apps/web/.env.local");
  const exampleEnv = path.resolve(import.meta.dirname, ".env.example");
  if (fs.existsSync(localEnv)) {
    loadEnvFile(localEnv);
  } else if (fs.existsSync(exampleEnv)) {
    loadEnvFile(exampleEnv);
  }
}

loadWorkspaceEnv();

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "apps/web/src"),
    },
  },
  test: {
    include: [
      "packages/**/src/**/*.test.ts",
      "apps/**/src/**/*.test.ts",
      "tests/unit/**/*.test.ts",
    ],
    exclude: ["**/node_modules/**", "**/.next/**", "tests/e2e/**"],
    environment: "node",
  },
});
