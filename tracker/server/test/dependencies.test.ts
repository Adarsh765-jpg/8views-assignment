import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { pool } from "../src/db";
import { insertTask, loginAs, resetDatabase, USERS } from "./helpers";

const app = createApp();

let api: Awaited<ReturnType<typeof loginAs>>;
let clientId: number;

beforeEach(async () => {
  await resetDatabase();
  api = await loginAs(app, USERS.agencyA.email);
  clientId = (await api.post("/api/clients").send({ name: "Acme" })).body.id;
});

afterAll(async () => {
  await pool.end();
});

/** Inserts a task for the test client straight into the database (any status) and returns its id. */
async function task(title: string, status: "todo" | "in_progress" | "done" = "todo"): Promise<number> {
  return insertTask(clientId, title, "2026-03-15", status);
}

function addDependency(taskId: number, dependsOnTaskId: unknown) {
  return api.post(`/api/tasks/${taskId}/dependencies`).send({ dependsOnTaskId });
}

function setStatus(taskId: number, status: string) {
  return api.patch(`/api/tasks/${taskId}`).send({ status });
}

async function statusInDatabase(taskId: number): Promise<string> {
  return (await pool.query("SELECT status FROM tasks WHERE id = $1", [taskId])).rows[0].status;
}

async function dependencyCount(): Promise<number> {
  return (await pool.query("SELECT count(*)::int AS n FROM task_dependencies")).rows[0].n;
}

describe("adding dependencies", () => {
  it("adds a direct dependency and reports the task as blocked", async () => {
    const design = await task("Design");
    const build = await task("Build");

    const response = await addDependency(build, design);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ id: build, dependsOn: [design], blocked: true });
  });

  it("lists dependencies and blocked state with the client's tasks", async () => {
    const design = await task("Design", "done");
    const copy = await task("Copy");
    const build = await task("Build");
    await addDependency(build, design);
    await addDependency(build, copy);

    const list = await api.get(`/api/clients/${clientId}/tasks`);
    const byTitle = Object.fromEntries(list.body.map((t: { title: string }) => [t.title, t]));
    expect(byTitle.Build).toMatchObject({ dependsOn: [design, copy], blocked: true });
    expect(byTitle.Design).toMatchObject({ dependsOn: [], blocked: false });
  });

  it("rejects a task depending on itself", async () => {
    const design = await task("Design");
    const response = await addDependency(design, design);
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe("A task cannot depend on itself");
  });

  it("gives 404, not 400, when another agency's task is made to depend on itself", async () => {
    const otherAgencyClient = (await pool.query("INSERT INTO clients (agency_id, name) VALUES (2, 'B') RETURNING id"))
      .rows[0].id;
    const otherAgencyTask = await insertTask(otherAgencyClient, "B task");
    const response = await addDependency(otherAgencyTask, otherAgencyTask);
    expect(response.status).toBe(404);
    expect(response.body.error.message).toBe("Task not found");
  });

  it("rejects the same dependency twice", async () => {
    const design = await task("Design");
    const build = await task("Build");
    await addDependency(build, design);

    const response = await addDependency(build, design);
    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe("This dependency already exists");
  });

  it("rejects a direct cycle", async () => {
    const design = await task("Design");
    const build = await task("Build");
    await addDependency(build, design);

    const response = await addDependency(design, build);
    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe(
      'This would create a circular dependency: "Build" already waits for "Design", directly or through other tasks',
    );
    expect(await dependencyCount()).toBe(1);
  });

  it("rejects an indirect cycle (Launch -> Build -> Design, then Design -> Launch)", async () => {
    const design = await task("Design");
    const build = await task("Build");
    const launch = await task("Launch");
    await addDependency(build, design);
    await addDependency(launch, build);

    const response = await addDependency(design, launch);
    expect(response.status).toBe(409);
    expect(response.body.error.message).toContain("circular dependency");
    expect(await dependencyCount()).toBe(2);
  });

  it("allows a diamond (two paths to the same prerequisite is not a cycle)", async () => {
    const design = await task("Design");
    const copy = await task("Copy");
    const build = await task("Build");
    await addDependency(copy, design);
    await addDependency(build, design);

    expect((await addDependency(build, copy)).status).toBe(201);
  });

  it("rejects a prerequisite from another client of the same agency", async () => {
    const otherClient = (await api.post("/api/clients").send({ name: "Other" })).body.id;
    const otherTask = await insertTask(otherClient, "Other task");
    const build = await task("Build");

    const response = await addDependency(build, otherTask);
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe("A task can only depend on tasks of the same client");
  });

  it("rejects a prerequisite from another agency with the same 404 as a missing task", async () => {
    const otherAgencyClient = (await pool.query("INSERT INTO clients (agency_id, name) VALUES (2, 'B') RETURNING id"))
      .rows[0].id;
    const otherAgencyTask = await insertTask(otherAgencyClient, "B task");
    const build = await task("Build");

    const otherAgency = await addDependency(build, otherAgencyTask);
    const missing = await addDependency(build, 999999);
    expect(otherAgency.status).toBe(404);
    expect(otherAgency.body).toEqual(missing.body);
    expect(otherAgency.body.error.message).toBe("Prerequisite task not found");
  });

  it("rejects adding an unfinished prerequisite to a task that has already started", async () => {
    const design = await task("Design");
    const build = await task("Build", "in_progress");

    const response = await addDependency(build, design);
    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe(
      '"Build" has already started, so it can only get prerequisites that are done. "Design" is not done yet.',
    );
  });

  it("allows adding a finished prerequisite to a task that has already started", async () => {
    const design = await task("Design", "done");
    const build = await task("Build", "in_progress");
    expect((await addDependency(build, design)).status).toBe(201);
  });

  it("rejects changes on an archived client", async () => {
    const design = await task("Design");
    const build = await task("Build");
    await api.post(`/api/clients/${clientId}/archive`);

    const response = await addDependency(build, design);
    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe("Client is archived and cannot be changed");
  });

  it.each([
    [{}, "dependsOnTaskId: dependsOnTaskId must be a task id (a positive whole number)"],
    [{ dependsOnTaskId: "5" }, "dependsOnTaskId: dependsOnTaskId must be a task id (a positive whole number)"],
    [{ dependsOnTaskId: 1.5 }, "dependsOnTaskId: dependsOnTaskId must be a task id (a positive whole number)"],
    [{ dependsOnTaskId: -1 }, "dependsOnTaskId: dependsOnTaskId must be a task id (a positive whole number)"],
  ])("rejects body %j with a 400", async (body, message) => {
    const build = await task("Build");
    const response = await api.post(`/api/tasks/${build}/dependencies`).send(body);
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe(message);
  });
});

describe("removing dependencies", () => {
  it("removes a dependency, which unblocks the task", async () => {
    const design = await task("Design");
    const build = await task("Build");
    await addDependency(build, design);

    const response = await api.delete(`/api/tasks/${build}/dependencies/${design}`);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ dependsOn: [], blocked: false });
  });

  it("returns 404 for a dependency that does not exist", async () => {
    const design = await task("Design");
    const build = await task("Build");
    const response = await api.delete(`/api/tasks/${build}/dependencies/${design}`);
    expect(response.status).toBe(404);
    expect(response.body.error.message).toBe("Dependency not found");
  });
});

describe("status changes with dependencies", () => {
  it("cannot start a task while a prerequisite is not done", async () => {
    const design = await task("Design", "in_progress");
    const build = await task("Build");
    await addDependency(build, design);

    const response = await setStatus(build, "in_progress");
    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('This task is blocked until these tasks are done: "Design"');
    expect(await statusInDatabase(build)).toBe("todo");
  });

  it("cannot skip straight to done while blocked", async () => {
    const design = await task("Design");
    const build = await task("Build");
    await addDependency(build, design);

    expect((await setStatus(build, "done")).status).toBe(409);
    expect(await statusInDatabase(build)).toBe("todo");
  });

  it("lists every unfinished prerequisite, and only those", async () => {
    const design = await task("Design");
    const copy = await task("Copy", "done");
    const photos = await task("Photos", "in_progress");
    const build = await task("Build");
    for (const prerequisite of [design, copy, photos]) await addDependency(build, prerequisite);

    const response = await setStatus(build, "in_progress");
    expect(response.body.error.message).toBe('This task is blocked until these tasks are done: "Design", "Photos"');
  });

  it("can start once every prerequisite is done", async () => {
    const design = await task("Design");
    const copy = await task("Copy");
    const build = await task("Build");
    await addDependency(build, design);
    await addDependency(build, copy);

    await setStatus(design, "done");
    expect((await setStatus(build, "in_progress")).status).toBe(409); // Copy still open
    await setStatus(copy, "done");

    const response = await setStatus(build, "in_progress");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "in_progress", blocked: false });
  });

  it("a chain unblocks step by step: Launch waits for Build, which waits for Design", async () => {
    const design = await task("Design");
    const build = await task("Build");
    const launch = await task("Launch");
    await addDependency(build, design);
    await addDependency(launch, build);

    // Build cannot be finished before Design, so a done Build means its chain is done too.
    expect((await setStatus(launch, "in_progress")).status).toBe(409);
    await setStatus(design, "done");
    await setStatus(build, "done");
    expect((await setStatus(launch, "in_progress")).status).toBe(200);
  });

  it("a blocked task can still be set back to todo", async () => {
    const design = await task("Design");
    const build = await task("Build");
    await addDependency(build, design);
    expect((await setStatus(build, "todo")).status).toBe(200);
  });

  it("cannot reopen a done prerequisite once a dependent task has started", async () => {
    const design = await task("Design", "done");
    const build = await task("Build");
    await addDependency(build, design);
    await setStatus(build, "in_progress");

    const response = await setStatus(design, "in_progress");
    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe(
      'This task cannot be reopened because these tasks depend on it and have already started: "Build"',
    );
    expect(await statusInDatabase(design)).toBe("done");
  });

  it("can reopen a done prerequisite while its dependents are still todo", async () => {
    const design = await task("Design", "done");
    const build = await task("Build");
    await addDependency(build, design);

    expect((await setStatus(design, "todo")).status).toBe(200);
    const list = await api.get(`/api/clients/${clientId}/tasks`);
    expect(list.body.find((t: { id: number }) => t.id === build).blocked).toBe(true);
  });
});

describe("concurrent changes (client row lock)", () => {
  it("of two opposite dependencies sent at the same moment, exactly one is accepted", async () => {
    for (let round = 0; round < 15; round++) {
      await pool.query("DELETE FROM task_dependencies");
      const a = await task(`A${round}`);
      const b = await task(`B${round}`);

      const [first, second] = await Promise.all([addDependency(a, b), addDependency(b, a)]);

      expect([first.status, second.status].sort()).toEqual([201, 409]);
      expect(await dependencyCount()).toBe(1);
    }
  });

  it("starting a task and reopening its prerequisite at the same moment never both succeed", async () => {
    for (let round = 0; round < 15; round++) {
      const design = await task(`Design${round}`, "done");
      const build = await task(`Build${round}`);
      await addDependency(build, design);

      const [start, reopen] = await Promise.all([setStatus(build, "in_progress"), setStatus(design, "todo")]);

      expect([start.status, reopen.status].sort()).toEqual([200, 409]);
      const started = (await statusInDatabase(build)) === "in_progress";
      const reopened = (await statusInDatabase(design)) === "todo";
      expect(started && reopened).toBe(false);
    }
  });
});
