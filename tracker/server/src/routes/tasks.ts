// HTTP layer for changing a task and its dependencies.
// Creating and listing tasks are under /api/clients/:id/tasks.

import { Router } from "express";
import { z } from "zod";
import { getAgencyId } from "../auth";
import * as tasks from "../services/tasks";
import { idParamSchema, idParamSchemaWith, idSchema, parseInput } from "../validation";

const updateTaskSchema = z.object({
  status: z.enum(["todo", "in_progress", "done"], {
    error: "Status must be 'todo', 'in_progress' or 'done'",
  }),
});

const addDependencySchema = z.object({
  dependsOnTaskId: idSchema("dependsOnTaskId must be a task id (a positive whole number)"),
});

const dependencyParamsSchema = z.object({
  id: idParamSchemaWith("Id must be a positive whole number"),
  dependsOnTaskId: idParamSchemaWith("Prerequisite id must be a positive whole number"),
});

export const tasksRouter = Router();

tasksRouter.patch("/:id", async (req, res) => {
  const { id } = parseInput(idParamSchema, req.params);
  const { status } = parseInput(updateTaskSchema, req.body);
  res.json(await tasks.updateTaskStatus(getAgencyId(res), id, status));
});

// Make task :id wait for another task of the same client.
tasksRouter.post("/:id/dependencies", async (req, res) => {
  const { id } = parseInput(idParamSchema, req.params);
  const { dependsOnTaskId } = parseInput(addDependencySchema, req.body);
  res.status(201).json(await tasks.addDependency(getAgencyId(res), id, dependsOnTaskId));
});

tasksRouter.delete("/:id/dependencies/:dependsOnTaskId", async (req, res) => {
  const { id, dependsOnTaskId } = parseInput(dependencyParamsSchema, req.params);
  res.json(await tasks.removeDependency(getAgencyId(res), id, dependsOnTaskId));
});
