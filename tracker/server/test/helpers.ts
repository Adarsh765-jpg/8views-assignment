import bcrypt from "bcryptjs";
import request from "supertest";
import { expect } from "vitest";
import type { Express } from "express";
import { pool } from "../src/db";

export const TEST_PASSWORD = "password123";
const TEST_PASSWORD_HASH = bcrypt.hashSync(TEST_PASSWORD, 10); // hashed once per test file

export const USERS = {
  agencyA: { agencyId: 1, email: "alice@agency-a.test" },
  agencyB: { agencyId: 2, email: "bob@agency-b.test" },
};

/**
 * Empties every table and restarts ids at 1, then creates:
 *   agency 1 "Agency A" with user alice@agency-a.test
 *   agency 2 "Agency B" with user bob@agency-b.test
 * Both users have the password TEST_PASSWORD.
 */
export async function resetDatabase(): Promise<void> {
  await pool.query("TRUNCATE task_dependencies, tasks, clients, users, agencies RESTART IDENTITY CASCADE");
  await pool.query("INSERT INTO agencies (name) VALUES ('Agency A'), ('Agency B')");
  await pool.query("INSERT INTO users (agency_id, email, password_hash) VALUES (1, $1, $3), (2, $2, $3)", [
    USERS.agencyA.email,
    USERS.agencyB.email,
    TEST_PASSWORD_HASH,
  ]);
}

/**
 * Logs in and returns a supertest "agent": it keeps the login cookie between
 * requests, like a browser, and sends the CSRF header on every request.
 */
export async function loginAs(app: Express, email: string) {
  const agent = request.agent(app).set("X-Requested-With", "test");
  const response = await agent.post("/api/auth/login").send({ email, password: TEST_PASSWORD });
  expect(response.status).toBe(200);
  return agent;
}

/** Inserts a client for agency 2 (Agency B) directly in the database and returns its id. */
export async function insertOtherAgencyClient(name: string): Promise<number> {
  const result = await pool.query<{ id: number }>(
    "INSERT INTO clients (agency_id, name) VALUES (2, $1) RETURNING id",
    [name],
  );
  return result.rows[0].id;
}

/** Inserts a task for an existing client directly in the database and returns its id. */
export async function insertTask(clientId: number, title: string, dueDate = "2026-03-15", status = "todo"): Promise<number> {
  const result = await pool.query<{ id: number }>(
    "INSERT INTO tasks (client_id, title, due_date, status) VALUES ($1, $2, $3, $4) RETURNING id",
    [clientId, title, dueDate, status],
  );
  return result.rows[0].id;
}
