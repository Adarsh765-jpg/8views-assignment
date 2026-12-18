// Runs once before all tests: recreates the tables in the TEST database.

import { applySchema } from "../scripts/apply-schema";

export default async function setup() {
  const testDatabaseUrl = process.env.TEST_DATABASE_URL;

  // Safety check: never let the tests wipe the development database.
  if (!testDatabaseUrl || !testDatabaseUrl.endsWith("_test")) {
    throw new Error(`TEST_DATABASE_URL must point to a database whose name ends in _test, got: ${testDatabaseUrl}`);
  }

  await applySchema(testDatabaseUrl);
}
