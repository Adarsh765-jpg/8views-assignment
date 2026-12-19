// `npm run db:setup`: recreates all tables in the development database and adds
// two demo agencies, each with one user and a few clients and tasks.
// WARNING: deletes all existing data.

import { readFile } from "node:fs/promises";
import bcrypt from "bcryptjs";
import pg from "pg";
import { applySchema } from "./apply-schema";

export const DEMO_PASSWORD = "password123";
const DEMO_USERS = [
  { agency: "Brightline Studio", email: "alice@brightline.test" }, // agency 1 (db:seed adds its 50,000 clients here)
  { agency: "Harbor PR", email: "bob@harborpr.test" },
];

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env in the repository root.");
}

await applySchema(connectionString);

const client = new pg.Client({ connectionString });
await client.connect();

const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
for (const user of DEMO_USERS) {
  const agency = await client.query<{ id: number }>("INSERT INTO agencies (name) VALUES ($1) RETURNING id", [user.agency]);
  await client.query("INSERT INTO users (agency_id, email, password_hash) VALUES ($1, $2, $3)", [
    agency.rows[0].id,
    user.email,
    passwordHash,
  ]);
}

// The demo due dates are CURRENT_DATE + n days. CURRENT_DATE follows the session's time zone,
// so use the app's APP_TIMEZONE: otherwise "due today" can be a day off from what the app shows.
await client.query("SELECT set_config('TimeZone', $1, false)", [process.env.APP_TIMEZONE ?? "UTC"]);
await client.query(await readFile(new URL("../db/demo-data.sql", import.meta.url), "utf8"));
await client.end();

console.log("Database ready. Demo logins (password for both: password123):");
for (const user of DEMO_USERS) console.log(`  ${user.email}  (${user.agency})`);
