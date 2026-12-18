import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { pool } from "../src/db";
import { getDashboard, OVERDUE_LIST_LIMIT, todayIn } from "../src/services/dashboard";
import { insertOtherAgencyClient, insertTask, loginAs, resetDatabase, USERS } from "./helpers";

const app = createApp();
const TODAY = "2026-03-15";

beforeEach(resetDatabase);
afterAll(async () => {
  await pool.end();
});

async function insertClient(name: string, options: { status?: string; archived?: boolean } = {}): Promise<number> {
  const result = await pool.query<{ id: number }>(
    `INSERT INTO clients (agency_id, name, status, archived_at)
     VALUES (1, $1, $2, CASE WHEN $3 THEN now() END) RETURNING id`,
    [name, options.status ?? "active", options.archived ?? false],
  );
  return result.rows[0].id;
}

describe("todayIn", () => {
  const evening = new Date("2026-03-14T20:00:00Z");

  it("gives the date in the configured time zone", () => {
    expect(todayIn("UTC", evening)).toBe("2026-03-14");
    expect(todayIn("Asia/Kolkata", evening)).toBe("2026-03-15"); // UTC+5:30, already past midnight
    expect(todayIn("America/New_York", new Date("2026-03-15T03:00:00Z"))).toBe("2026-03-14"); // UTC-4 in March
  });

  it("pads months and days with a zero", () => {
    expect(todayIn("UTC", new Date("2026-01-05T12:00:00Z"))).toBe("2026-01-05");
  });
});

describe("getDashboard", () => {
  it("counts and lists only overdue tasks: due before today, not done, client not archived", async () => {
    const acme = await insertClient("Acme");
    await insertTask(acme, "Yesterday, todo", "2026-03-14", "todo"); // overdue
    await insertTask(acme, "Last month, in progress", "2026-02-15", "in_progress"); // overdue
    await insertTask(acme, "Yesterday, done", "2026-03-14", "done"); // done: not overdue
    await insertTask(acme, "Due today", "2026-03-15", "todo"); // today: not overdue yet
    await insertTask(acme, "Tomorrow", "2026-03-16", "todo"); // future

    const archived = await insertClient("Old Archived", { archived: true });
    await insertTask(archived, "Archived overdue", "2026-01-01", "todo"); // archived client: ignored

    const dashboard = await getDashboard(1, TODAY, "UTC");

    expect(dashboard).toMatchObject({ today: TODAY, timeZone: "UTC", overdueTasks: 2, outstandingTasks: 4 });
    expect(dashboard.overdueByClient).toEqual([
      {
        clientId: acme,
        clientName: "Acme",
        tasks: [
          expect.objectContaining({ title: "Last month, in progress", dueDate: "2026-02-15", daysOverdue: 28 }),
          expect.objectContaining({ title: "Yesterday, todo", dueDate: "2026-03-14", daysOverdue: 1 }),
        ],
      },
    ]);
  });

  it("counts active clients: not paused and not archived", async () => {
    await insertClient("Active 1");
    await insertClient("Active 2");
    await insertClient("Paused", { status: "paused" });
    await insertClient("Archived", { archived: true });

    expect((await getDashboard(1, TODAY, "UTC")).activeClients).toBe(2);
  });

  it("still counts overdue tasks of a paused client (it is not archived)", async () => {
    const paused = await insertClient("Paused", { status: "paused" });
    await insertTask(paused, "Late", "2026-03-01", "todo");
    expect((await getDashboard(1, TODAY, "UTC")).overdueTasks).toBe(1);
  });

  it("groups by client, putting the client with the oldest overdue task first", async () => {
    const zeta = await insertClient("Zeta");
    const alpha = await insertClient("Alpha");
    await insertTask(alpha, "Alpha late", "2026-03-10");
    await insertTask(zeta, "Zeta very late", "2026-01-10");
    await insertTask(zeta, "Zeta late", "2026-03-12");

    const groups = (await getDashboard(1, TODAY, "UTC")).overdueByClient;
    expect(groups.map((g) => g.clientName)).toEqual(["Zeta", "Alpha"]);
    expect(groups[0].tasks.map((t) => t.title)).toEqual(["Zeta very late", "Zeta late"]);
  });

  it("never includes another agency's data", async () => {
    const other = await insertOtherAgencyClient("Other Agency Client");
    await insertTask(other, "Their late task", "2026-01-01");

    const dashboard = await getDashboard(1, TODAY, "UTC");
    expect(dashboard).toMatchObject({ activeClients: 0, outstandingTasks: 0, overdueTasks: 0, overdueByClient: [] });
  });

  it(`lists at most ${OVERDUE_LIST_LIMIT} tasks, the most overdue, but counts all of them`, async () => {
    const acme = await insertClient("Acme");
    await pool.query(
      `INSERT INTO tasks (client_id, title, due_date)
       SELECT $1, 'Task ' || n, DATE '2026-03-14' - n FROM generate_series(1, $2::int) AS n`,
      [acme, OVERDUE_LIST_LIMIT + 50],
    );

    const dashboard = await getDashboard(1, TODAY, "UTC");
    expect(dashboard.overdueTasks).toBe(OVERDUE_LIST_LIMIT + 50);
    expect(dashboard.listedOverdueTasks).toBe(OVERDUE_LIST_LIMIT);
    const listed = dashboard.overdueByClient[0].tasks;
    expect(listed).toHaveLength(OVERDUE_LIST_LIMIT);
    expect(listed[0].daysOverdue).toBe(OVERDUE_LIST_LIMIT + 51); // the oldest one is first
  });
});

describe("GET /api/dashboard", () => {
  it("needs a login", async () => {
    expect((await request(app).get("/api/dashboard")).status).toBe(401);
  });

  it("uses today's date in APP_TIMEZONE and only the logged-in agency's data", async () => {
    const other = await insertOtherAgencyClient("Other Agency Client");
    await insertTask(other, "Their late task", "2000-01-01");
    const acme = await insertClient("Acme");
    await insertTask(acme, "Ours, very late", "2000-01-01");

    const api = await loginAs(app, USERS.agencyA.email);
    const response = await api.get("/api/dashboard");

    expect(response.status).toBe(200);
    expect(response.body.today).toBe(todayIn(process.env.APP_TIMEZONE ?? "UTC"));
    expect(response.body).toMatchObject({ activeClients: 1, outstandingTasks: 1, overdueTasks: 1 });
    expect(response.body.overdueByClient.map((g: { clientName: string }) => g.clientName)).toEqual(["Acme"]);
  });
});
