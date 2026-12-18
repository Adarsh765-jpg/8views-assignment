// HTTP layer for clients: read and validate the request, call a service, send the result.
// Business rules live in services/clients.ts and services/tasks.ts.

import { Router } from "express";
import { z } from "zod";
import { getAgencyId } from "../agency";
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

const listClientsQuerySchema = z.object({
  search: z.string().trim().max(200, "Search must be at most 200 characters").optional(),
});

const createTaskSchema = z.object({
  title: z
    .string({ error: "Title is required and must be text" })
    .trim()
    .min(1, "Title cannot be empty")
    .max(200, "Title must be at most 200 characters"),
  dueDate: z.iso.date({ error: "Due date must be a real date in YYYY-MM-DD format" }),
});

export const clientsRouter = Router();

clientsRouter.get("/", async (req, res) => {
  const { search } = parseInput(listClientsQuerySchema, req.query);
  res.json(await clients.listClients(getAgencyId(res), search));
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
