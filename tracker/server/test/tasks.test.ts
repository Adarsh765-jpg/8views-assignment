import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { pool } from "../src/db";
import { insertOtherAgencyClient, insertTask, resetDatabase, loginAs, USERS } from "./helpers";

const app = createApp();

// Every test starts with a clean database, logged in as Agency A.
let api: Awaited<ReturnType<typeof loginAs>>;
beforeEach(async () => {
  await resetDatabase();
  api = await loginAs(app, USERS.agencyA.email);
});
afterAll(async () => {
  await pool.end();
});

async function createClient(name = "Acme") {
  const response = await api.post("/api/clients").send({ name });
  return response.body.id as number;
}

describe("POST /api/clients/:id/tasks", () => {
  it("creates a task with status todo and the exact due date", async () => {
    const clientId = await createClient();
    const response = await api
      .post(`/api/clients/${clientId}/tasks`)
      .send({ title: "  Write proposal ", dueDate: "2026-03-15" });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ clientId, title: "Write proposal", dueDate: "2026-03-15", status: "todo" });
  });

  it("accepts 29 February in a leap year", async () => {
    const clientId = await createClient();
    const response = await api.post(`/api/clients/${clientId}/tasks`).send({ title: "T", dueDate: "2028-02-29" });
    expect(response.status).toBe(201);
  });

  it.each([
    [{ dueDate: "2026-03-15" }, "title: Title is required and must be text"],
    [{ title: "  ", dueDate: "2026-03-15" }, "title: Title cannot be empty"],
    [{ title: "T" }, "dueDate: Due date must be a real date in YYYY-MM-DD format"],
    [{ title: "T", dueDate: "2026-02-30" }, "dueDate: Due date must be a real date in YYYY-MM-DD format"],
    [{ title: "T", dueDate: "2027-02-29" }, "dueDate: Due date must be a real date in YYYY-MM-DD format"],
    [{ title: "T", dueDate: "15/03/2026" }, "dueDate: Due date must be a real date in YYYY-MM-DD format"],
    [{ title: "T", dueDate: "2026-03-15T10:00:00Z" }, "dueDate: Due date must be a real date in YYYY-MM-DD format"],
  ])("rejects %j with a clear 400", async (body, message) => {
    const clientId = await createClient();
    const response = await api.post(`/api/clients/${clientId}/tasks`).send(body);
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { message } });
  });

  it("lists every problem at once", async () => {
    const clientId = await createClient();
    const response = await api.post(`/api/clients/${clientId}/tasks`).send({ title: "", dueDate: "nope" });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe(
      "title: Title cannot be empty; dueDate: Due date must be a real date in YYYY-MM-DD format",
    );
  });

  it("rejects adding a task to an archived client with 409", async () => {
    const clientId = await createClient();
    await api.post(`/api/clients/${clientId}/archive`);
    const response = await api.post(`/api/clients/${clientId}/tasks`).send({ title: "T", dueDate: "2026-03-15" });
    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe("Client is archived and cannot be changed");
  });

  it("returns 404 for another agency's client and creates nothing", async () => {
    const otherId = await insertOtherAgencyClient("Theirs");
    const response = await api.post(`/api/clients/${otherId}/tasks`).send({ title: "T", dueDate: "2026-03-15" });
    expect(response.status).toBe(404);
    const count = await pool.query("SELECT count(*)::int AS n FROM tasks");
    expect(count.rows[0].n).toBe(0);
  });
});

describe("GET /api/clients/:id/tasks", () => {
  it("returns an empty list for a client with no tasks", async () => {
    const clientId = await createClient();
    const response = await api.get(`/api/clients/${clientId}/tasks`);
    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it("lists only that client's tasks, soonest due first", async () => {
    const clientId = await createClient("A");
    const otherClientId = await createClient("B");
    await insertTask(clientId, "Later", "2026-05-01");
    await insertTask(clientId, "Sooner", "2026-01-10");
    await insertTask(otherClientId, "Not mine", "2026-01-01");

    const response = await api.get(`/api/clients/${clientId}/tasks`);
    expect(response.body.map((t: { title: string }) => t.title)).toEqual(["Sooner", "Later"]);
  });

  it("still lists the tasks of an archived client", async () => {
    const clientId = await createClient();
    await insertTask(clientId, "Old work");
    await api.post(`/api/clients/${clientId}/archive`);
    const response = await api.get(`/api/clients/${clientId}/tasks`);
    expect(response.body).toHaveLength(1);
  });

  it("returns 404 for another agency's client", async () => {
    const otherId = await insertOtherAgencyClient("Theirs");
    await insertTask(otherId, "Secret");
    const response = await api.get(`/api/clients/${otherId}/tasks`);
    expect(response.status).toBe(404);
  });
});

describe("PATCH /api/tasks/:id", () => {
  it("changes the status", async () => {
    const clientId = await createClient();
    const taskId = await insertTask(clientId, "T");
    for (const status of ["in_progress", "done", "todo"]) {
      const response = await api.patch(`/api/tasks/${taskId}`).send({ status });
      expect(response.status).toBe(200);
      expect(response.body.status).toBe(status);
    }
  });

  it("rejects an unknown status", async () => {
    const clientId = await createClient();
    const taskId = await insertTask(clientId, "T");
    const response = await api.patch(`/api/tasks/${taskId}`).send({ status: "finished" });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe("status: Status must be 'todo', 'in_progress' or 'done'");
  });

  it("returns 404 for a task that does not exist", async () => {
    const response = await api.patch("/api/tasks/999").send({ status: "done" });
    expect(response.status).toBe(404);
    expect(response.body.error.message).toBe("Task not found");
  });

  it("rejects changing a task of an archived client with 409", async () => {
    const clientId = await createClient();
    const taskId = await insertTask(clientId, "T");
    await api.post(`/api/clients/${clientId}/archive`);
    const response = await api.patch(`/api/tasks/${taskId}`).send({ status: "done" });
    expect(response.status).toBe(409);
  });

  it("returns 404 for another agency's task and does not change it", async () => {
    const otherId = await insertOtherAgencyClient("Theirs");
    const taskId = await insertTask(otherId, "Secret");
    const response = await api.patch(`/api/tasks/${taskId}`).send({ status: "done" });
    expect(response.status).toBe(404);
    const stored = await pool.query("SELECT status FROM tasks WHERE id = $1", [taskId]);
    expect(stored.rows[0].status).toBe("todo");
  });
});
