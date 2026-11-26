import { defineConfig } from "drizzle-kit";
import { loadDatabaseEnvIfMissing } from "./src/env";

loadDatabaseEnvIfMissing();

export default defineConfig({
  schema: "./src/schema.ts",
  out: "./migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
  verbose: true,
  strict: true,
});
