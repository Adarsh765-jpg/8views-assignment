// HTTP layer for clients: read and validate the request, call a service, send the result.
// Business rules live in services/clients.ts and services/tasks.ts.

import { Router } from "express";
import { z } from "zod";
import { getAgencyId } from "../auth";
import { decodeCursor, encodeCursor } from "../cursor";
import * as clients from "../services/clients";
import * as tasks from "../services/tasks";
import { idParamSchema, parseInput } from "../validation";

const clientName = z
  .string({ error: "Name is required and must be text" })
  .trim()
  .min(1, "Name cannot be empty")
  .max(200, "Name must be at most 200 characters");

const clientStatus = z.enum(["active", "paused"], { error: "Status must be 'active' or 'paused'" });

const createClientSchema = z.object({
  name: clientName,
  status: clientStatus.default("active"),
});

const updateClientSchema = z
  .object({ name: clientName.optional(), status: clientStatus.optional() })
  .refine((body) => body.name !== undefined || body.status !== undefined, "Send a name and/or a status to change");

const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

const listClientsQuerySchema = z.object({
  search: z.string({ error: "Search must be text" }).trim().max(200, "Search must be at most 200 characters").optional(),
  limit: z.coerce
    .number({ error: "Limit must be a number" })
    .int("Limit must be a whole number")
    .min(1, "Limit must be at least 1")
    .max(MAX_PAGE_SIZE, `Limit must be at most ${MAX_PAGE_SIZE}`)
    .default(DEFAULT_PAGE_SIZE),
  cursor: z
    .string({ error: "Cursor must be text" })
    .transform((text, context) => {
      const cursor = decodeCursor(text);
      if (cursor === null) {
        context.addIssue({ code: "custom", message: "Cursor is invalid. Start again from the first page." });
        return z.NEVER;
      }
      return cursor;
    })
    .optional(),
});

const createTaskSchema = z.object({
  title: z
    .string({ error: "Title is required and must be text" })
    .trim()
    .min(1, "Title cannot be empty")
    .max(200, "Title must be at most 200 characters"),
  dueDate: z.iso
    .date({ error: "Due date must be a real date in YYYY-MM-DD format", abort: true })
    // The format allows years like 0000, which PostgreSQL cannot store.
    .refine((date) => date >= "1900-01-01", "Due date must be in 1900 or later"),
});

export const clientsRouter = Router();

clientsRouter.get("/", async (req, res) => {
  const options = parseInput(listClientsQuerySchema, req.query);
  const page = await clients.listClients(getAgencyId(res), options);
  res.json({
    items: page.items,
    nextCursor: page.nextCursor ? encodeCursor(page.nextCursor) : null,
  });
});

clientsRouter.post("/", async (req, res) => {
  const input = parseInput(createClientSchema, req.body);
  res.status(201).json(await clients.createClient(getAgencyId(res), input));
});

clientsRouter.get("/:id", async (req, res) => {
  const { id } = parseInput(idParamSchema, req.params);
  res.json(await clients.getClient(getAgencyId(res), id));
});

clientsRouter.patch("/:id", async (req, res) => {
  const { id } = parseInput(idParamSchema, req.params);
  const changes = parseInput(updateClientSchema, req.body);
  res.json(await clients.updateClient(getAgencyId(res), id, changes));
});

clientsRouter.post("/:id/archive", async (req, res) => {
  const { id } = parseInput(idParamSchema, req.params);
  res.json(await clients.archiveClient(getAgencyId(res), id));
});

clientsRouter.get("/:id/tasks", async (req, res) => {
  const { id } = parseInput(idParamSchema, req.params);
  res.json(await tasks.listTasks(getAgencyId(res), id));
});

clientsRouter.post("/:id/tasks", async (req, res) => {
  const { id } = parseInput(idParamSchema, req.params);
  const input = parseInput(createTaskSchema, req.body);
  res.status(201).json(await tasks.createTask(getAgencyId(res), id, input));
});
