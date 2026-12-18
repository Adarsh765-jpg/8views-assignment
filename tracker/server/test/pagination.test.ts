import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { encodeCursor } from "../src/cursor";
import { pool } from "../src/db";
import { resetDatabase, loginAs, USERS } from "./helpers";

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

/** Inserts clients for agency 1 directly (faster than the API). */
async function insertClients(names: string[], agencyId = 1): Promise<void> {
  await pool.query("INSERT INTO clients (agency_id, name) SELECT $1, unnest($2::text[])", [agencyId, names]);
}

/** Follows nextCursor until the last page and returns every page's items. */
async function fetchAllPages(query: Record<string, string | number>) {
  const pages: { id: number; name: string }[][] = [];
  let cursor: string | null = null;
  do {
    const response = await api
      .get("/api/clients")
      .query(cursor ? { ...query, cursor } : query);
    expect(response.status).toBe(200);
    pages.push(response.body.items);
    cursor = response.body.nextCursor;
  } while (cursor !== null && pages.length < 100);
  return pages;
}

describe("client list pagination", () => {
  it("returns 20 clients per page by default", async () => {
    await insertClients(Array.from({ length: 25 }, (_, i) => `Client ${String(i).padStart(2, "0")}`));
    const response = await api.get("/api/clients");
    expect(response.body.items).toHaveLength(20);
    expect(response.body.nextCursor).toEqual(expect.any(String));
  });

  it("returns nextCursor null on the last page, even when it is exactly full", async () => {
    await insertClients(["A", "B", "C", "D"]);
    const pages = await fetchAllPages({ limit: 2 });
    expect(pages.map((page) => page.length)).toEqual([2, 2]); // no empty third page
  });

  it("returns every client exactly once, in A-Z order, across all pages", async () => {
    const names = Array.from({ length: 53 }, (_, i) => `Client ${String(i).padStart(2, "0")}`);
    await insertClients([...names].reverse()); // inserted in the wrong order on purpose
    const pages = await fetchAllPages({ limit: 10 });

    expect(pages.map((page) => page.length)).toEqual([10, 10, 10, 10, 10, 3]);
    expect(pages.flat().map((client) => client.name)).toEqual(names);
  });

  it("does not skip or repeat clients that share the same name", async () => {
    // 7 clients all called "Acme": only the id can tell them apart.
    await insertClients(["Acme", "Acme", "Acme", "Acme", "Acme", "Acme", "Acme", "Zeta"]);
    const pages = await fetchAllPages({ limit: 3 });
    const ids = pages.flat().map((client) => client.id);

    expect(ids).toHaveLength(8);
    expect(new Set(ids).size).toBe(8);
    expect(ids).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("paginates search results too", async () => {
    await insertClients(["Acme 1", "Other", "Acme 2", "acme 3", "Nope", "ACME 4", "Acme 5"]);
    const pages = await fetchAllPages({ search: "acme", limit: 2 });
    expect(pages.flat().map((client) => client.name)).toEqual(["Acme 1", "Acme 2", "acme 3", "ACME 4", "Acme 5"]);
  });

  it("never returns archived clients or another agency's clients on any page", async () => {
    await insertClients(["A", "B", "C", "D", "E", "F"]);
    await insertClients(["B2", "C2", "D2"], 2);
    await pool.query("UPDATE clients SET archived_at = now() WHERE name IN ('B', 'E')");

    const pages = await fetchAllPages({ limit: 2 });
    expect(pages.flat().map((client) => client.name)).toEqual(["A", "C", "D", "F"]);
  });

  it("orders names alphabetically regardless of upper or lower case", async () => {
    await insertClients(["beta", "Alpha", "Gamma", "delta"]);
    const response = await api.get("/api/clients");
    expect(response.body.items.map((client: { name: string }) => client.name)).toEqual(["Alpha", "beta", "delta", "Gamma"]);
  });
});

describe("client list query validation", () => {
  it.each([
    ["0", "limit: Limit must be at least 1"],
    ["101", "limit: Limit must be at most 100"],
    ["2.5", "limit: Limit must be a whole number"],
    ["abc", "limit: Limit must be a number"],
  ])("rejects limit=%s with a clear 400", async (limit, message) => {
    const response = await api.get("/api/clients").query({ limit });
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { message } });
  });

  it.each([
    ["not-a-cursor"],
    [Buffer.from("not json").toString("base64url")],
    [Buffer.from(JSON.stringify({ name: "A" })).toString("base64url")], // id missing
    [Buffer.from(JSON.stringify({ name: "A", id: -5 })).toString("base64url")],
  ])("rejects the damaged cursor %s with a clear 400", async (cursor) => {
    const response = await api.get("/api/clients").query({ cursor });
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { message: "cursor: Cursor is invalid. Start again from the first page." } });
  });

  it("accepts a cursor it created", async () => {
    await insertClients(["A", "B"]);
    const response = await api.get("/api/clients").query({ cursor: encodeCursor({ name: "A", id: 1 }) });
    expect(response.body.items.map((client: { name: string }) => client.name)).toEqual(["B"]);
  });

  it("rejects a repeated search parameter", async () => {
    const response = await api.get("/api/clients?search=a&search=b");
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe("search: Search must be text");
  });

  it("rejects a search longer than 200 characters", async () => {
    const response = await api.get("/api/clients").query({ search: "a".repeat(201) });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe("search: Search must be at most 200 characters");
  });
});
