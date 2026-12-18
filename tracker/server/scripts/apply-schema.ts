import { readFile } from "node:fs/promises";
import pg from "pg";

const SCHEMA_PATH = new URL("../db/schema.sql", import.meta.url);

/** Drops and recreates every table in the given database by running db/schema.sql. */
export async function applySchema(connectionString: string): Promise<void> {
  const schemaSql = await readFile(SCHEMA_PATH, "utf8");
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query(schemaSql);
  } finally {
    await client.end();
  }
}
