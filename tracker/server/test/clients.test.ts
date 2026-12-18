import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { pool } from "../src/db";
import { insertOtherAgencyClient, resetDatabase } from "./helpers";

const app = createApp();

beforeEach(resetDatabase);
afterAll(async () => {
  await pool.end();
});

async function createClient(body: object) {
  const response = await request(app).post("/api/clients").send(body);
  expect(response.status).toBe(201);
  return response.body;
}

describe("POST /api/clients", () => {
  it("creates a client, trimming the name and defaulting status to active", async () => {
    const response = await request(app).post("/api/clients").send({ name: "  Acme Pvt Ltd  " });
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ id: 1, name: "Acme Pvt Ltd", status: "active", archivedAt: null });
  });

  it("accepts an explicit paused status", async () => {
    expect(await createClient({ name: "Blue Ocean", status: "paused" })).toMatchObject({ status: "paused" });
  });

  it.each([
    [{}, "name: Name is required and must be text"],
    [{ name: "   " }, "name: Name cannot be empty"],
    [{ name: 42 }, "name: Name is required and must be text"],
    [{ name: "a".repeat(201) }, "name: Name must be at most 200 characters"],
    [{ name: "Acme", status: "archived" }, "status: Status must be 'active' or 'paused'"],
  ])("rejects %j with a clear 400", async (body, message) => {
    const response = await request(app).post("/api/clients").send(body);
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { message } });
  });
});

describe("GET /api/clients", () => {
  it("returns an empty list when there are no clients", async () => {
    const response = await request(app).get("/api/clients");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ items: [], nextCursor: null });
  });

  it("lists clients A-Z and hides archived ones", async () => {
    await createClient({ name: "Zeta" });
    const archived = await createClient({ name: "Beta" });
    await createClient({ name: "alpha" });
    await request(app).post(`/api/clients/${archived.id}/archive`);

    const response = await request(app).get("/api/clients");
    expect(response.body.items.map((c: { name: string }) => c.name)).toEqual(["alpha", "Zeta"]);
  });

  it("searches by name, case-insensitively, anywhere in the name", async () => {
    await createClient({ name: "Acme Pvt Ltd" });
    await createClient({ name: "Blue Ocean Media" });
    await createClient({ name: "ACME Foods" });

    const response = await request(app).get("/api/clients").query({ search: "acme" });
    expect(response.body.items.map((c: { name: string }) => c.name)).toEqual(["ACME Foods", "Acme Pvt Ltd"]);
  });

  it("treats % and _ in the search as normal characters, not wildcards", async () => {
    await createClient({ name: "50% Off Store" });
    await createClient({ name: "Plain Store" });
    await createClient({ name: "a_b Studio" });

    const percent = await request(app).get("/api/clients").query({ search: "%" });
    expect(percent.body.items.map((c: { name: string }) => c.name)).toEqual(["50% Off Store"]);

    const underscore = await request(app).get("/api/clients").query({ search: "_" });
    expect(underscore.body.items.map((c: { name: string }) => c.name)).toEqual(["a_b Studio"]);
  });

  it("ignores a blank search", async () => {
    await createClient({ name: "Acme" });
    const response = await request(app).get("/api/clients").query({ search: "   " });
    expect(response.body.items).toHaveLength(1);
  });

  it("never lists another agency's clients", async () => {
    await createClient({ name: "Mine" });
    await insertOtherAgencyClient("Theirs");
    const response = await request(app).get("/api/clients");
    expect(response.body.items.map((c: { name: string }) => c.name)).toEqual(["Mine"]);
  });
});

describe("GET /api/clients/:id", () => {
  it("returns the client", async () => {
    const client = await createClient({ name: "Acme" });
    const response = await request(app).get(`/api/clients/${client.id}`);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id: client.id, name: "Acme" });
  });

  it("returns 404 for an id that does not exist", async () => {
    const response = await request(app).get("/api/clients/999");
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { message: "Client not found" } });
  });

  it("returns the same 404 for another agency's client", async () => {
    const otherId = await insertOtherAgencyClient("Theirs");
    const response = await request(app).get(`/api/clients/${otherId}`);
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { message: "Client not found" } });
  });

  it.each(["abc", "0", "-1", "1.5", "99999999999"])("rejects the id %s with a 400", async (id) => {
    const response = await request(app).get(`/api/clients/${id}`);
    expect(response.status).toBe(400);
    expect(response.body.error.message).toMatch(/^id: Id/);
  });
});

describe("PATCH /api/clients/:id", () => {
  it("changes only the fields that are sent", async () => {
    const client = await createClient({ name: "Acme" });

    const renamed = await request(app).patch(`/api/clients/${client.id}`).send({ name: "Acme Ltd" });
    expect(renamed.status).toBe(200);
    expect(renamed.body).toMatchObject({ name: "Acme Ltd", status: "active" });

    const paused = await request(app).patch(`/api/clients/${client.id}`).send({ status: "paused" });
    expect(paused.body).toMatchObject({ name: "Acme Ltd", status: "paused" });
  });

  it("rejects an empty change", async () => {
    const client = await createClient({ name: "Acme" });
    const response = await request(app).patch(`/api/clients/${client.id}`).send({});
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe("Send a name and/or a status to change");
  });

  it("rejects editing an archived client with 409", async () => {
    const client = await createClient({ name: "Acme" });
    await request(app).post(`/api/clients/${client.id}/archive`);
    const response = await request(app).patch(`/api/clients/${client.id}`).send({ name: "New" });
    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe("Client is archived and cannot be changed");
  });

  it("returns 404 for another agency's client and does not change it", async () => {
    const otherId = await insertOtherAgencyClient("Theirs");
    const response = await request(app).patch(`/api/clients/${otherId}`).send({ name: "Hacked" });
    expect(response.status).toBe(404);
    const stored = await pool.query("SELECT name FROM clients WHERE id = $1", [otherId]);
    expect(stored.rows[0].name).toBe("Theirs");
  });
});

describe("POST /api/clients/:id/archive", () => {
  it("archives the client, which stays in the database", async () => {
    const client = await createClient({ name: "Acme" });
    const response = await request(app).post(`/api/clients/${client.id}/archive`);
    expect(response.status).toBe(200);
    expect(response.body.archivedAt).not.toBeNull();

    const stillThere = await request(app).get(`/api/clients/${client.id}`);
    expect(stillThere.status).toBe(200);
    expect(stillThere.body.archivedAt).not.toBeNull();
  });

  it("archiving twice succeeds and keeps the first archive time", async () => {
    const client = await createClient({ name: "Acme" });
    const first = await request(app).post(`/api/clients/${client.id}/archive`);
    const second = await request(app).post(`/api/clients/${client.id}/archive`);
    expect(second.status).toBe(200);
    expect(second.body.archivedAt).toBe(first.body.archivedAt);
  });

  it("returns 404 for another agency's client and does not archive it", async () => {
    const otherId = await insertOtherAgencyClient("Theirs");
    const response = await request(app).post(`/api/clients/${otherId}/archive`);
    expect(response.status).toBe(404);
    const stored = await pool.query("SELECT archived_at FROM clients WHERE id = $1", [otherId]);
    expect(stored.rows[0].archived_at).toBeNull();
  });
});
