// `npm run db:setup`: recreates all tables in the development database.
// WARNING: deletes all existing data.

import pg from "pg";
import { applySchema } from "./apply-schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env in the repository root.");
}

await applySchema(connectionString);

// TEMPORARY until Phase 7 (login): the API acts as agency 1, so create it.
const client = new pg.Client({ connectionString });
await client.connect();
await client.query("INSERT INTO agencies (name) VALUES ('Demo Agency')");
await client.end();

console.log("Database schema created (with Demo Agency, id 1).");
