// Races between two requests, made repeatable: a second database connection
// holds the lock on the client row while the API request runs, so the request
// always has to wait, and we decide exactly what commits before it continues.
import pg from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { pool } from "../src/db";
import { insertTask, loginAs, resetDatabase, USERS } from "./helpers";

const app = createApp();
let api: Awaited<ReturnType<typeof loginAs>>;
let clientId: number;
let other: pg.PoolClient; // "another request" that we control step by step

beforeEach(async () => {
  await resetDatabase();
  api = await loginAs(app, USERS.agencyA.email);
  clientId = (await api.post("/api/clients").send({ name: "Acme" })).body.id;
  other = await pool.connect();
});

afterAll(async () => {
  await pool.end();
});

/** Waits (up to 2 s) until some connection is waiting for a row lock. */
async function waitUntilARequestIsBlocked(): Promise<void> {
  for (let i = 0; i < 100; i++) {
    const waiting = await pool.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock'");
    if (waiting.rows[0].n > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/**
 * Starts `request` while `other` holds an open transaction that ran `sql`,
 * then commits `other` and returns the request's response.
 */
async function runWhileOtherCommits<T>(sql: string[], request: () => PromiseLike<T>): Promise<T> {
  await other.query("BEGIN");
  for (const statement of sql) await other.query(statement);
  const pending = Promise.resolve(request()); // starts the HTTP request
  await waitUntilARequestIsBlocked();
  await other.query("COMMIT");
  other.release();
  return pending;
}

describe("a change that waited for the client lock sees what committed meanwhile", () => {
  it("does not add an unfinished prerequisite to a task that was started meanwhile", async () => {
    const build = await insertTask(clientId, "Build");
    const design = await insertTask(clientId, "Design");

    const response = await runWhileOtherCommits(
      [`SELECT id FROM clients WHERE id = ${clientId} FOR UPDATE`, `UPDATE tasks SET status = 'in_progress' WHERE id = ${build}`],
      () => api.post(`/api/tasks/${build}/dependencies`).send({ dependsOnTaskId: design }),
    );

    expect(response.status).toBe(409);
    expect((await pool.query("SELECT count(*)::int AS n FROM task_dependencies")).rows[0].n).toBe(0);
  });

  it("does not add a task to a client that was archived meanwhile", async () => {
    const response = await runWhileOtherCommits(
      [`UPDATE clients SET archived_at = now() WHERE id = ${clientId}`],
      () => api.post(`/api/clients/${clientId}/tasks`).send({ title: "Late", dueDate: "2026-03-15" }),
    );

    expect(response.status).toBe(409);
    expect((await pool.query("SELECT count(*)::int AS n FROM tasks")).rows[0].n).toBe(0);
  });

  it("does not rename a client that was archived meanwhile", async () => {
    const response = await runWhileOtherCommits(
      [`UPDATE clients SET archived_at = now() WHERE id = ${clientId}`],
      () => api.patch(`/api/clients/${clientId}`).send({ name: "Renamed" }),
    );

    expect(response.status).toBe(409);
    expect((await pool.query("SELECT name FROM clients WHERE id = $1", [clientId])).rows[0].name).toBe("Acme");
  });

  it("keeps the first archive time when two archives arrive together", async () => {
    const response = await runWhileOtherCommits(
      [`UPDATE clients SET archived_at = '2026-01-01T00:00:00Z' WHERE id = ${clientId}`],
      () => api.post(`/api/clients/${clientId}/archive`),
    );

    expect(response.status).toBe(200);
    expect(response.body.archivedAt).toBe("2026-01-01T00:00:00.000Z");
  });
});
