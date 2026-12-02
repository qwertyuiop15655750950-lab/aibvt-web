import { configDefaults, defineConfig } from "vitest/config";
import path from "node:path";

// Only an explicitly supplied test database enables suites that write to PostgreSQL.
const databaseEnabled = Boolean(process.env.DATABASE_URL?.trim());
const databaseSuites = [
  "announcements",
  "api-business",
  "creator-contracts",
  "import-purge",
  "import-real-data",
  "integration",
  "merchant-recruits",
  "public-api",
  "sms",
  "t4-sync",
  "uploads",
  "verification",
  "verification-cleanup",
  "verification-crypto",
  "workbenches-db",
].map((name) => `tests/${name}.test.ts`);

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    exclude: [...configDefaults.exclude, ...(databaseEnabled ? [] : databaseSuites)],
    env: { AIBVT_DATABASE_TESTS: databaseEnabled ? "1" : "0" },
    setupFiles: ["./tests/setup-env.ts"],
    testTimeout: 30000,
  },
});
