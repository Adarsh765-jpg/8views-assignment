// Business rules and database access for tasks.
// A task belongs to a client, so agency ownership is always checked through
// the task's client.

import { pool } from "../db";
import { HttpError } from "../errors";
import { assertNotArchived, getClient } from "./clients";

export type TaskStatus = "todo" | "in_progress" | "done";

export interface Task {
  id: number;
  clientId: number;
  title: string;
  dueDate: string; // "YYYY-MM-DD"
  status: TaskStatus;
  createdAt: Date;
  updatedAt: Date;
}

const TASK_COLUMNS = `
  tasks.id,
  tasks.client_id AS "clientId",
  tasks.title,
  tasks.due_date AS "dueDate",
  tasks.status,
  tasks.created_at AS "createdAt",
  tasks.updated_at AS "updatedAt"`;

/** A client's tasks, soonest due first. Throws 404 if the client is not this agency's. */
export async function listTasks(agencyId: number, clientId: number): Promise<Task[]> {
  await getClient(agencyId, clientId);

  const result = await pool.query<Task>(
    `SELECT ${TASK_COLUMNS} FROM tasks WHERE client_id = $1 ORDER BY due_date, id`,
    [clientId],
  );
  return result.rows;
}

export async function createTask(
  agencyId: number,
  clientId: number,
  input: { title: string; dueDate: string },
): Promise<Task> {
  const client = await getClient(agencyId, clientId);
  assertNotArchived(client);

  const result = await pool.query<Task>(
    `INSERT INTO tasks (client_id, title, due_date)
     VALUES ($1, $2, $3)
     RETURNING ${TASK_COLUMNS}`,
    [clientId, input.title, input.dueDate],
  );
  return result.rows[0];
}

export async function updateTaskStatus(agencyId: number, taskId: number, status: TaskStatus): Promise<Task> {
  // Find the task only if its client belongs to this agency.
  const found = await pool.query<{ clientArchivedAt: Date | null }>(
    `SELECT clients.archived_at AS "clientArchivedAt"
       FROM tasks
       JOIN clients ON clients.id = tasks.client_id
      WHERE tasks.id = $1 AND clients.agency_id = $2`,
    [taskId, agencyId],
  );
  if (found.rows.length === 0) {
    throw new HttpError(404, "Task not found");
  }
  if (found.rows[0].clientArchivedAt !== null) {
    throw new HttpError(409, "Client is archived and cannot be changed");
  }

  const result = await pool.query<Task>(
    `UPDATE tasks SET status = $2, updated_at = now() WHERE id = $1 RETURNING ${TASK_COLUMNS}`,
    [taskId, status],
  );
  return result.rows[0];
}
