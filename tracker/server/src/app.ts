import express from "express";
import { useDemoAgency } from "./agency";
import { pool } from "./db";
import { errorHandler, notFoundHandler } from "./errors";
import { clientsRouter } from "./routes/clients";
import { tasksRouter } from "./routes/tasks";

/**
 * Builds the Express app without starting it, so tests can send requests to
 * it directly. Express 5 passes errors thrown in async handlers to errorHandler.
 */
export function createApp() {
  const app = express();
  app.use(express.json());

  app.get("/api/health", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok", database: "ok" });
    } catch {
      res.status(503).json({ status: "error", database: "unreachable" });
    }
  });

  app.use("/api/clients", useDemoAgency, clientsRouter);
  app.use("/api/tasks", useDemoAgency, tasksRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
