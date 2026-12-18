import express from "express";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { pool } from "../src/db";
import { errorHandler, HttpError } from "../src/errors";

afterAll(async () => {
  await pool.end();
});

describe("app foundation", () => {
  it("reports healthy when the database is reachable", async () => {
    const response = await request(createApp()).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok", database: "ok" });
  });

  it("returns a JSON 404 for an unknown route", async () => {
    const response = await request(createApp()).get("/api/does-not-exist");
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { message: "Route not found: GET /api/does-not-exist" } });
  });

  it("returns a JSON 400 for a body that is not valid JSON", async () => {
    const response = await request(createApp())
      .post("/api/health")
      .set("X-Requested-With", "test")
      .set("Content-Type", "application/json")
      .send("{ not json");
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { message: "Request body is not valid JSON" } });
  });
});

describe("database connection", () => {
  it("returns DATE columns as plain YYYY-MM-DD strings (no time zone shift)", async () => {
    const result = await pool.query("SELECT '2026-03-15'::date AS due_date");
    expect(result.rows[0].due_date).toBe("2026-03-15");
  });
});

describe("errorHandler", () => {
  // A tiny app with routes that throw, to test the handler on its own.
  function appThatThrows(error: unknown) {
    const app = express();
    app.get("/boom", () => {
      throw error;
    });
    app.use(errorHandler);
    return app;
  }

  it("uses the status and message of an HttpError", async () => {
    const response = await request(appThatThrows(new HttpError(409, "Already exists"))).get("/boom");
    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: { message: "Already exists" } });
  });

  it("hides the details of unexpected errors behind a generic 500", async () => {
    const response = await request(appThatThrows(new Error("secret internal detail"))).get("/boom");
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: { message: "Something went wrong" } });
    expect(JSON.stringify(response.body)).not.toContain("secret");
  });
});
