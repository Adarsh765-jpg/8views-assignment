// `npm run db:setup`: recreates all tables in the development database.
// WARNING: deletes all existing data.

import { applySchema } from "./apply-schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env in the repository root.");
}

await applySchema(connectionString);
console.log("Database schema created.");
