// Agency A must never see or change Agency B's clients or tasks, even by
// guessing ids. Both agencies use the real API, logged in as themselves.

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { pool } from "../src/db";
import { loginAs, resetDatabase, USERS } from "./helpers";

const app = createApp();

let agencyA: Awaited<ReturnType<typeof loginAs>>;
let agencyB: Awaited<ReturnType<typeof loginAs>>;
let bClientId: number;
let bTaskId: number;

beforeEach(async () => {
  await resetDatabase();
  agencyA = await loginAs(app, USERS.agencyA.email);
  agencyB = await loginAs(app, USERS.agencyB.email);

  // Agency B creates a client with a task through the API.
  bClientId = (await agencyB.post("/api/clients").send({ name: "B Secret Client" })).body.id;
  bTaskId = (await agencyB.post(`/api/clients/${bClientId}/tasks`).send({ title: "B secret task", dueDate: "2026-03-15" }))
    .body.id;
});

afterAll(async () => {
  await pool.end();
});

/** Agency B's data, read straight from the database, to prove nothing changed. */
async function agencyBData() {
  const client = await pool.query("SELECT name, status, archived_at FROM clients WHERE id = $1", [bClientId]);
  const tasks = await pool.query("SELECT title, status FROM tasks WHERE client_id = $1 ORDER BY id", [bClientId]);
  return { client: client.rows[0], tasks: tasks.rows };
}

describe("agency isolation", () => {
  it("Agency A's list and search never include Agency B's clients", async () => {
    await agencyA.post("/api/clients").send({ name: "A Client" });

    const list = await agencyA.get("/api/clients");
    expect(list.body.items.map((c: { name: string }) => c.name)).toEqual(["A Client"]);

    const search = await agencyA.get("/api/clients").query({ search: "secret" });
    expect(search.body.items).toEqual([]);
  });

  it.each([
    ["read the client", "get", () => `/api/clients/${bClientId}`, undefined],
    ["read its tasks", "get", () => `/api/clients/${bClientId}/tasks`, undefined],
    ["edit the client", "patch", () => `/api/clients/${bClientId}`, { name: "Hacked", status: "paused" }],
    ["archive the client", "post", () => `/api/clients/${bClientId}/archive`, undefined],
    ["add a task to it", "post", () => `/api/clients/${bClientId}/tasks`, { title: "Injected", dueDate: "2026-01-01" }],
    ["change its task", "patch", () => `/api/tasks/${bTaskId}`, { status: "done" }],
  ] as const)("Agency A cannot %s: 404, and nothing changes", async (_action, method, path, body) => {
    const before = await agencyBData();

    const response = await agencyA[method](path()).send(body);

    expect(response.status).toBe(404);
    expect(JSON.stringify(response.body)).not.toContain("Secret"); // no data leaks in the error
    expect(await agencyBData()).toEqual(before);
  });

  it("returns exactly the same response for Agency B's client as for an id that does not exist", async () => {
    const otherAgencys = await agencyA.get(`/api/clients/${bClientId}`);
    const missing = await agencyA.get("/api/clients/999999");
    expect(otherAgencys.status).toBe(missing.status);
    expect(otherAgencys.body).toEqual(missing.body);
  });

  it("ignores an agencyId sent in the request body", async () => {
    const response = await agencyA.post("/api/clients").send({ name: "Sneaky", agencyId: 2 });
    expect(response.status).toBe(201);
    const stored = await pool.query("SELECT agency_id FROM clients WHERE id = $1", [response.body.id]);
    expect(stored.rows[0].agency_id).toBe(1);
  });

  it("Agency B still has full access to its own data", async () => {
    expect((await agencyB.get(`/api/clients/${bClientId}`)).status).toBe(200);
    expect((await agencyB.patch(`/api/tasks/${bTaskId}`).send({ status: "done" })).status).toBe(200);
  });
});
