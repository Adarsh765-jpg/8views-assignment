// HTTP layer for changing a task. Creating and listing tasks are under /api/clients/:id/tasks.

import { Router } from "express";
import { z } from "zod";
import { getAgencyId } from "../agency";
import * as tasks from "../services/tasks";
import { idParamSchema, parseInput } from "../validation";

const updateTaskSchema = z.object({
  status: z.enum(["todo", "in_progress", "done"], {
    error: "Status must be 'todo', 'in_progress' or 'done'",
  }),
});

export const tasksRouter = Router();

tasksRouter.patch("/:id", async (req, res) => {
  const { id } = parseInput(idParamSchema, req.params);
  const { status } = parseInput(updateTaskSchema, req.body);
  res.json(await tasks.updateTaskStatus(getAgencyId(res), id, status));
});
