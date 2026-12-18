// `npm run db:benchmark`: times the main queries on the seeded database
// (run `npm run db:setup` and `npm run db:seed` first), once with the indexes
// and once without them, and prints how PostgreSQL ran each query.
//
// "Without indexes" drops them inside a transaction and rolls back at the end,
// so the database is left exactly as it was.

import pg from "pg";
import { buildListClientsQuery, type ClientCursor } from "../src/services/clients";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env in the repository root.");
}

const AGENCY_ID = 1;
const PAGE_SIZE = 20;
const RUNS = 15;

interface Case {
  label: string;
  text: string;
  params: unknown[];
}

const db = new pg.Client({ connectionString });
await db.connect();

const total = await db.query("SELECT count(*)::int AS n FROM clients WHERE agency_id = $1 AND archived_at IS NULL", [AGENCY_ID]);
if (total.rows[0].n < 10_000) {
  throw new Error("Not enough clients. Run `npm run db:seed` first.");
}

// A cursor pointing 40,000 clients into the list, to test a deep page.
const deep = await db.query<ClientCursor>(
  `SELECT name, id FROM clients WHERE agency_id = $1 AND archived_at IS NULL
    ORDER BY name, id OFFSET 39999 LIMIT 1`,
  [AGENCY_ID],
);
const deepCursor = deep.rows[0];
const busiestClient = await db.query<{ id: number }>("SELECT client_id AS id FROM tasks LIMIT 1");

const cases: Case[] = [
  { label: "First page", ...query({ limit: PAGE_SIZE }) },
  { label: "Page at client 40,000 (keyset)", ...query({ limit: PAGE_SIZE, cursor: deepCursor }) },
  {
    label: "Page at client 40,000 (OFFSET, for comparison)",
    text: `SELECT id, name FROM clients WHERE agency_id = $1 AND archived_at IS NULL
            ORDER BY name, id OFFSET 40000 LIMIT ${PAGE_SIZE + 1}`,
    params: [AGENCY_ID],
  },
  { label: 'Search "ocean" (common word)', ...query({ limit: PAGE_SIZE, search: "ocean" }) },
  { label: 'Search "49999" (one match)', ...query({ limit: PAGE_SIZE, search: "49999" }) },
  { label: 'Search "zzz" (no match)', ...query({ limit: PAGE_SIZE, search: "zzz" }) },
  {
    label: "One client's tasks",
    text: "SELECT id, title, due_date, status FROM tasks WHERE client_id = $1 ORDER BY due_date, id",
    params: [busiestClient.rows[0].id],
  },
];

console.log(`\n${total.rows[0].n} non-archived clients. Median of ${RUNS} runs each.\n`);

console.log("WITH indexes");
await runAll();

await db.query("BEGIN");
await db.query("DROP INDEX clients_list_idx");
await db.query("DROP INDEX tasks_client_due_idx");
console.log("\nWITHOUT indexes (dropped inside a transaction, rolled back afterwards)");
await runAll();
await db.query("ROLLBACK");

await db.end();

function query(options: { limit: number; cursor?: ClientCursor; search?: string }) {
  return buildListClientsQuery(AGENCY_ID, options);
}

async function runAll() {
  for (const benchmarkCase of cases) {
    const median = await medianMilliseconds(benchmarkCase);
    const plan = await describePlan(benchmarkCase);
    console.log(`  ${benchmarkCase.label.padEnd(48)} ${median.toFixed(2).padStart(7)} ms   ${plan}`);
  }
}

async function medianMilliseconds({ text, params }: Case): Promise<number> {
  const times: number[] = [];
  for (let run = 0; run < RUNS; run++) {
    const start = performance.now();
    await db.query(text, params);
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  return times[Math.floor(times.length / 2)];
}

/** Short summary of how PostgreSQL ran the query, e.g. "Limit > Index Scan (clients_list_idx), 21 rows read". */
async function describePlan({ text, params }: Case): Promise<string> {
  const result = await db.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${text}`, params);
  const plan = result.rows[0]["QUERY PLAN"][0].Plan;
  const steps: string[] = [];
  let rowsRead = 0;

  function walk(node: Record<string, any>) {
    steps.push(node["Index Name"] ? `${node["Node Type"]} (${node["Index Name"]})` : node["Node Type"]);
    if (!node.Plans) {
      // A leaf node reads from a table or index; count rows it produced or filtered out.
      rowsRead += (node["Actual Rows"] ?? 0) + (node["Rows Removed by Filter"] ?? 0);
    }
    for (const child of node.Plans ?? []) walk(child);
  }
  walk(plan);

  return `${steps.join(" > ")}, ${Math.round(rowsRead).toLocaleString("en-US")} rows read`;
}
