import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { pool } from "../src/db";
import { loginAs, resetDatabase, TEST_PASSWORD, USERS } from "./helpers";

const app = createApp();
const CSRF = { "X-Requested-With": "test" };

beforeEach(resetDatabase);
afterAll(async () => {
  await pool.end();
});

function login(body: object) {
  return request(app).post("/api/auth/login").set(CSRF).send(body);
}

/** Logs in and returns just the token from the login cookie. */
async function loginToken(email: string): Promise<string> {
  const response = await login({ email, password: TEST_PASSWORD });
  return response.headers["set-cookie"][0].split(";")[0].replace("token=", "");
}

/** A request carrying a hand-made token in the login cookie. */
function withToken(token: string) {
  return request(app).get("/api/clients").set("Cookie", `token=${token}`);
}

describe("POST /api/auth/login", () => {
  it("logs in and sets an HttpOnly, SameSite=Lax cookie that lasts 8 hours", async () => {
    const response = await login({ email: USERS.agencyA.email, password: TEST_PASSWORD });

    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({ id: 1, email: USERS.agencyA.email, agencyId: 1, agencyName: "Agency A", timeZone: "UTC" });

    const cookie = response.headers["set-cookie"][0];
    expect(cookie).toMatch(/^token=/);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Max-Age=28800");
    expect(cookie).not.toContain("Secure"); // plain HTTP in development; Secure in production
  });

  it("does not send the password hash back", async () => {
    const response = await login({ email: USERS.agencyA.email, password: TEST_PASSWORD });
    expect(JSON.stringify(response.body)).not.toMatch(/password|hash|\$2[aby]\$/i);
  });

  it("ignores upper case and spaces around the email", async () => {
    const response = await login({ email: "  ALICE@Agency-A.test ", password: TEST_PASSWORD });
    expect(response.status).toBe(200);
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const wrongPassword = await login({ email: USERS.agencyA.email, password: "wrong" });
    const unknownEmail = await login({ email: "nobody@nowhere.test", password: TEST_PASSWORD });

    for (const response of [wrongPassword, unknownEmail]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: { message: "Email or password is incorrect" } });
      expect(response.headers["set-cookie"]).toBeUndefined();
    }
  });

  it("rejects a missing email or password with a 400", async () => {
    const response = await login({});
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe("email: Email is required; password: Password is required");
  });
});

describe("GET /api/auth/me and POST /api/auth/logout", () => {
  it("returns the logged-in user", async () => {
    const agent = await loginAs(app, USERS.agencyB.email);
    const response = await agent.get("/api/auth/me");
    expect(response.body.user).toMatchObject({ email: USERS.agencyB.email, agencyName: "Agency B" });
  });

  it("returns 401 when not logged in", async () => {
    const response = await request(app).get("/api/auth/me");
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: { message: "Please log in" } });
  });

  it("logout clears the cookie, so the next request is not logged in", async () => {
    const agent = await loginAs(app, USERS.agencyA.email);
    const logout = await agent.post("/api/auth/logout");
    expect(logout.status).toBe(204);
    expect(logout.headers["set-cookie"][0]).toMatch(/^token=;.*Expires=Thu, 01 Jan 1970/);

    const after = await agent.get("/api/clients");
    expect(after.status).toBe(401);
  });
});

describe("protected endpoints", () => {
  it.each([
    ["GET", "/api/clients"],
    ["POST", "/api/clients"],
    ["GET", "/api/clients/1"],
    ["PATCH", "/api/clients/1"],
    ["POST", "/api/clients/1/archive"],
    ["GET", "/api/clients/1/tasks"],
    ["POST", "/api/clients/1/tasks"],
    ["PATCH", "/api/tasks/1"],
  ])("%s %s returns 401 without a login", async (method, path) => {
    const response = await request(app)[method.toLowerCase() as "get"](path).set(CSRF).send({});
    expect(response.status).toBe(401);
  });

  it("rejects a token signed with a different secret", async () => {
    const token = jwt.sign({ agencyId: 1 }, "some-other-secret-that-is-long-enough-123", { subject: "1" });
    expect((await withToken(token)).status).toBe(401);
  });

  it("rejects a token whose agency was changed by hand", async () => {
    const realToken = await loginToken(USERS.agencyA.email);

    // Change agencyId 1 -> 2 in the payload but keep the old signature.
    const [header, payload, signature] = realToken.split(".");
    const changed = JSON.parse(Buffer.from(payload, "base64url").toString());
    changed.agencyId = 2;
    const forged = [header, Buffer.from(JSON.stringify(changed)).toString("base64url"), signature].join(".");

    expect((await withToken(forged)).status).toBe(401);
    expect((await withToken(realToken)).status).toBe(200); // the real one still works
  });

  it('rejects an unsigned token (algorithm "none")', async () => {
    const token = jwt.sign({ agencyId: 1 }, "", { subject: "1", algorithm: "none" });
    expect((await withToken(token)).status).toBe(401);
  });

  it("rejects an expired token", async () => {
    const token = jwt.sign(
      { agencyId: 1, exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET as string,
      { subject: "1" },
    );
    const response = await withToken(token);
    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe("Your session has expired. Please log in again.");
  });
});

describe("CSRF protection", () => {
  it("rejects a request that changes data without the X-Requested-With header", async () => {
    const token = await loginToken(USERS.agencyA.email);
    const response = await request(app).post("/api/clients").set("Cookie", `token=${token}`).send({ name: "Sneaky" });
    expect(response.status).toBe(403);
    expect(response.body.error.message).toBe("Missing X-Requested-With header");
  });

  it("rejects a request from another website's origin", async () => {
    const agent = await loginAs(app, USERS.agencyA.email);
    const response = await agent.post("/api/clients").set("Origin", "https://evil.example").send({ name: "Sneaky" });
    expect(response.status).toBe(403);
    expect(response.body.error.message).toBe("Request origin is not allowed");
    const count = await pool.query("SELECT count(*)::int AS n FROM clients");
    expect(count.rows[0].n).toBe(0);
  });

  it("accepts a request from our own frontend's origin", async () => {
    const agent = await loginAs(app, USERS.agencyA.email);
    const response = await agent.post("/api/clients").set("Origin", "http://localhost:5173").send({ name: "Fine" });
    expect(response.status).toBe(201);
  });

  it("protects the login form too", async () => {
    const response = await request(app).post("/api/auth/login").send({ email: USERS.agencyA.email, password: TEST_PASSWORD });
    expect(response.status).toBe(403);
  });

  it("does not need the header for reading data", async () => {
    const agent = request.agent(app);
    await agent.post("/api/auth/login").set(CSRF).send({ email: USERS.agencyA.email, password: TEST_PASSWORD });
    expect((await agent.get("/api/clients")).status).toBe(200);
  });
});
