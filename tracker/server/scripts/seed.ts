// `npm run db:seed`: adds 50,000 clients and 150,000 tasks to agency 1 (Brightline Studio).
// Run `npm run db:setup` first.

import { readFile } from "node:fs/promises";
import pg from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env in the repository root.");
}

const seedSql = await readFile(new URL("../db/seed-50k.sql", import.meta.url), "utf8");
const client = new pg.Client({ connectionString });
await client.connect();

const started = performance.now();
await client.query(seedSql);
const seconds = ((performance.now() - started) / 1000).toFixed(1);

const counts = await client.query(
  `SELECT (SELECT count(*) FROM clients)::int AS clients,
          (SELECT count(*) FROM clients WHERE archived_at IS NOT NULL)::int AS archived,
          (SELECT count(*) FROM tasks)::int AS tasks`,
);
await client.end();

const { clients, archived, tasks } = counts.rows[0];
console.log(`Seeded in ${seconds}s: ${clients} clients (${archived} archived), ${tasks} tasks.`);
