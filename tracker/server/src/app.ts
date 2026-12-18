import express from "express";
import { csrfProtection, requireAuth } from "./auth";
import { pool } from "./db";
import { errorHandler, notFoundHandler } from "./errors";
import { authRouter } from "./routes/auth";
import { clientsRouter } from "./routes/clients";
import { dashboardRouter } from "./routes/dashboard";
import { tasksRouter } from "./routes/tasks";

/**
 * Builds the Express app without starting it, so tests can send requests to
 * it directly. Express 5 passes errors thrown in async handlers to errorHandler.
 */
export function createApp() {
  const app = express();

  // Checked before anything else: requests that change data must prove they
  // come from our own frontend (see csrfProtection).
  app.use(csrfProtection);
  app.use(express.json());

  app.get("/api/health", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok", database: "ok" });
    } catch {
      res.status(503).json({ status: "error", database: "unreachable" });
    }
  });

  app.use("/api/auth", authRouter);

  // Everything below needs a logged-in user. requireAuth sets the agency
  // from the verified login token.
  app.use("/api/clients", requireAuth, clientsRouter);
  app.use("/api/tasks", requireAuth, tasksRouter);
  app.use("/api/dashboard", requireAuth, dashboardRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
