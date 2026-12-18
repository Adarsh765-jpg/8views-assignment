import { defineConfig } from "vitest/config";

// Load the repository-root .env (if present) so TEST_DATABASE_URL is available.
try {
  process.loadEnvFile("../../.env");
} catch {
  // No .env file: rely on variables already set in the environment.
}

export default defineConfig({
  test: {
    globalSetup: ["./test/global-setup.ts"],
    // The app's code reads DATABASE_URL, so point it at the test database.
    env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? "" },
    // Test files share one database, so run them one after another.
    fileParallelism: false,
  },
});
