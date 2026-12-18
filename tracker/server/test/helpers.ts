import { pool } from "../src/db";

/**
 * Empties every table and restarts ids at 1, then creates:
 *   agency 1 "Demo Agency"  - the agency the API acts as (until login exists)
 *   agency 2 "Other Agency" - used to check one agency cannot reach another's data
 */
export async function resetDatabase(): Promise<void> {
  await pool.query("TRUNCATE task_dependencies, tasks, clients, users, agencies RESTART IDENTITY CASCADE");
  await pool.query("INSERT INTO agencies (name) VALUES ('Demo Agency'), ('Other Agency')");
}

/** Inserts a client for another agency directly in the database and returns its id. */
export async function insertOtherAgencyClient(name: string): Promise<number> {
  const result = await pool.query<{ id: number }>(
    "INSERT INTO clients (agency_id, name) VALUES (2, $1) RETURNING id",
    [name],
  );
  return result.rows[0].id;
}

/** Inserts a task for an existing client directly in the database and returns its id. */
export async function insertTask(clientId: number, title: string, dueDate = "2026-03-15"): Promise<number> {
  const result = await pool.query<{ id: number }>(
    "INSERT INTO tasks (client_id, title, due_date) VALUES ($1, $2, $3) RETURNING id",
    [clientId, title, dueDate],
  );
  return result.rows[0].id;
}
