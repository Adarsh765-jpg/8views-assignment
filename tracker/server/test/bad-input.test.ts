// Unusual input must get a clear 4xx answer, never a 500 "Something went wrong".
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { pool } from "../src/db";
import { loginAs, resetDatabase, USERS } from "./helpers";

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

describe("requests Express itself rejects keep their 4xx status", () => {
  it("a URL with broken %-encoding gets 400", async () => {
    const response = await api.patch("/api/tasks/%E0").send({ status: "todo" });
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { message: "The request could not be read" } });
  });

  it("a body over 100 KB gets 413", async () => {
    const response = await api.post("/api/clients").send({ name: "a".repeat(120_000) });
    expect(response.status).toBe(413);
    expect(response.body).toEqual({ error: { message: "Request body is too large" } });
  });
});

describe("the NUL character (\\u0000), which PostgreSQL text cannot store", () => {
  const nulMessage = { error: { message: "Text cannot contain the NUL character (\\u0000)" } };

  it("is rejected in a client name", async () => {
    const response = await api.post("/api/clients").send({ name: "a\u0000b" });
    expect(response.status).toBe(400);
    expect(response.body).toEqual(nulMessage);
  });

  it("is rejected in a search", async () => {
    const response = await api.get("/api/clients").query({ search: "\u0000" });
    expect(response.status).toBe(400);
  });

  it("is rejected in a task title", async () => {
    const response = await api.post(`/api/clients/${clientId}/tasks`).send({ title: "x\u0000", dueDate: "2026-03-15" });
    expect(response.status).toBe(400);
  });

  it("is rejected in a login email", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .set("X-Requested-With", "test")
      .send({ email: "alice\u0000@agency-a.test", password: "x" });
    expect(response.status).toBe(400);
  });
});

describe("other values the database would refuse", () => {
  it("rejects a hand-made cursor whose id does not fit in an integer", async () => {
    const cursor = Buffer.from(JSON.stringify({ name: "a", id: 3_000_000_000 })).toString("base64url");
    const response = await api.get("/api/clients").query({ cursor });
    expect(response.status).toBe(400);
  });

  it("rejects a due date in year 0000 (PostgreSQL has no year 0)", async () => {
    const response = await api.post(`/api/clients/${clientId}/tasks`).send({ title: "x", dueDate: "0000-01-01" });
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { message: "dueDate: Due date must be in 1900 or later" } });
  });

  it("treats a login cookie with broken %-encoding as not logged in (401)", async () => {
    const response = await request(app).get("/api/clients").set("Cookie", "token=%E0");
    expect(response.status).toBe(401);
  });
});
