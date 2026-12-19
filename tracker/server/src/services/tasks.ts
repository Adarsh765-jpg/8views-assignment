// Business rules and database access for tasks and task dependencies.
// A task belongs to a client, so agency ownership is always checked through
// the task's client.

import type { PoolClient } from "pg";
import { pool, withTransaction } from "../db";
import { HttpError } from "../errors";
import { getClient } from "./clients";
import { type DependencyEdge, wouldCreateCycle } from "./dependencyGraph";

export type TaskStatus = "todo" | "in_progress" | "done";

export interface Task {
  id: number;
  clientId: number;
  title: string;
  dueDate: string; // "YYYY-MM-DD"
  status: TaskStatus;
  dependsOn: number[]; // ids of the tasks this one waits for
  blocked: boolean; // true while any of those is not done
  createdAt: Date;
  updatedAt: Date;
}

const TASK_COLUMNS = `
  tasks.id,
  tasks.client_id AS "clientId",
  tasks.title,
  tasks.due_date AS "dueDate",
  tasks.status,
  ARRAY(
    SELECT depends_on_task_id FROM task_dependencies
     WHERE task_dependencies.task_id = tasks.id
     ORDER BY depends_on_task_id
  ) AS "dependsOn",
  EXISTS (
    SELECT 1 FROM task_dependencies
      JOIN tasks AS prerequisite ON prerequisite.id = task_dependencies.depends_on_task_id
     WHERE task_dependencies.task_id = tasks.id AND prerequisite.status <> 'done'
  ) AS blocked,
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
  // Lock the client row first, so an archive sent at the same moment cannot
  // commit between our "not archived" check and the insert.
  return withTransaction(async (db) => {
    await lockClient(db, agencyId, clientId);
    const result = await db.query<Task>(
      `INSERT INTO tasks (client_id, title, due_date)
       VALUES ($1, $2, $3)
       RETURNING ${TASK_COLUMNS}`,
      [clientId, input.title, input.dueDate],
    );
    return result.rows[0];
  });
}

/** Locks this agency's client row until the transaction ends. 404 if missing, 409 if archived. */
async function lockClient(db: PoolClient, agencyId: number, clientId: number): Promise<void> {
  const result = await db.query<{ archivedAt: Date | null }>(
    `SELECT archived_at AS "archivedAt" FROM clients WHERE id = $1 AND agency_id = $2 FOR UPDATE`,
    [clientId, agencyId],
  );
  if (result.rows.length === 0) {
    throw new HttpError(404, "Client not found");
  }
  if (result.rows[0].archivedAt !== null) {
    throw new HttpError(409, "Client is archived and cannot be changed");
  }
}

interface LockedTask {
  id: number;
  clientId: number;
  title: string;
  status: TaskStatus;
}

/**
 * Finds a task of this agency and locks its client's row until the transaction ends.
 *
 * Every change that involves dependencies (adding or removing one, changing a
 * status) takes this same lock first, so for one client those changes run one
 * at a time. Without it, two requests could each check the rules, both pass,
 * and together break them: for example "A depends on B" and "B depends on A"
 * added at the same moment, or a task started while its prerequisite is reopened.
 * Different clients have different rows, so they never wait for each other.
 */
async function findTaskAndLockClient(db: PoolClient, agencyId: number, taskId: number): Promise<LockedTask> {
  // Step 1: find the task's client and lock it.
  const owner = await db.query<{ clientId: number }>(
    `SELECT tasks.client_id AS "clientId"
       FROM tasks
       JOIN clients ON clients.id = tasks.client_id
      WHERE tasks.id = $1 AND clients.agency_id = $2
        FOR UPDATE OF clients`,
    [taskId, agencyId],
  );
  if (owner.rows.length === 0) {
    throw new HttpError(404, "Task not found");
  }
  await lockClient(db, agencyId, owner.rows[0].clientId); // already locked; re-reads archived_at fresh

  // Step 2: read the task only now, in a new statement. If step 1 had to wait
  // for another request's lock, its own reading of the task is from before that
  // request committed (PostgreSQL only refreshes the locked row, not the joined
  // one). A new statement sees the latest committed status.
  const task = await db.query<LockedTask>(
    `SELECT id, client_id AS "clientId", title, status FROM tasks WHERE id = $1`,
    [taskId],
  );
  return task.rows[0];
}

async function getTask(db: PoolClient, taskId: number): Promise<Task> {
  const result = await db.query<Task>(`SELECT ${TASK_COLUMNS} FROM tasks WHERE id = $1`, [taskId]);
  return result.rows[0];
}

/** Formats task titles for error messages: "Kickoff call", "Send proposal" */
function titles(rows: { title: string }[]): string {
  return rows.map((row) => `"${row.title}"`).join(", ");
}

/**
 * Changes a task's status, enforcing the dependency rules:
 *  - it can only become in progress or done when all its prerequisites are done
 *    (so a blocked task cannot skip straight to done either);
 *  - a done task cannot be reopened while tasks that depend on it have started,
 *    because that would leave a started task with an unfinished prerequisite.
 */
export async function updateTaskStatus(agencyId: number, taskId: number, status: TaskStatus): Promise<Task> {
  return withTransaction(async (db) => {
    const task = await findTaskAndLockClient(db, agencyId, taskId);

    if (status !== "todo") {
      const unfinished = await db.query<{ title: string }>(
        `SELECT prerequisite.title
           FROM task_dependencies
           JOIN tasks AS prerequisite ON prerequisite.id = task_dependencies.depends_on_task_id
          WHERE task_dependencies.task_id = $1 AND prerequisite.status <> 'done'
          ORDER BY prerequisite.id`,
        [taskId],
      );
      if (unfinished.rows.length > 0) {
        throw new HttpError(409, `This task is blocked until these tasks are done: ${titles(unfinished.rows)}`);
      }
    }

    if (task.status === "done" && status !== "done") {
      const started = await db.query<{ title: string }>(
        `SELECT dependent.title
           FROM task_dependencies
           JOIN tasks AS dependent ON dependent.id = task_dependencies.task_id
          WHERE task_dependencies.depends_on_task_id = $1 AND dependent.status <> 'todo'
          ORDER BY dependent.id`,
        [taskId],
      );
      if (started.rows.length > 0) {
        throw new HttpError(
          409,
          `This task cannot be reopened because these tasks depend on it and have already started: ${titles(started.rows)}`,
        );
      }
    }

    await db.query("UPDATE tasks SET status = $2, updated_at = now() WHERE id = $1", [taskId, status]);
    return getTask(db, taskId);
  });
}

/** Makes `taskId` wait for `prerequisiteId`. Returns the updated task. */
export async function addDependency(agencyId: number, taskId: number, prerequisiteId: number): Promise<Task> {
  return withTransaction(async (db) => {
    const task = await findTaskAndLockClient(db, agencyId, taskId);

    // Checked after the lookup, so another agency's task still gives 404.
    if (taskId === prerequisiteId) {
      throw new HttpError(400, "A task cannot depend on itself");
    }

    // Look the prerequisite up within the same agency, so another agency's task
    // gives the same 404 as a task that does not exist.
    const found = await db.query<{ clientId: number; title: string; status: TaskStatus }>(
      `SELECT tasks.client_id AS "clientId", tasks.title, tasks.status
         FROM tasks JOIN clients ON clients.id = tasks.client_id
        WHERE tasks.id = $1 AND clients.agency_id = $2`,
      [prerequisiteId, agencyId],
    );
    if (found.rows.length === 0) {
      throw new HttpError(404, "Prerequisite task not found");
    }
    const prerequisite = found.rows[0];
    if (prerequisite.clientId !== task.clientId) {
      throw new HttpError(400, "A task can only depend on tasks of the same client");
    }

    // All dependencies of this client. Both tasks belong to it, and dependencies
    // never cross clients, so any cycle would have to be inside this list.
    const edges = await db.query<DependencyEdge>(
      `SELECT task_dependencies.task_id AS "taskId", task_dependencies.depends_on_task_id AS "dependsOnTaskId"
         FROM task_dependencies
         JOIN tasks ON tasks.id = task_dependencies.task_id
        WHERE tasks.client_id = $1`,
      [task.clientId],
    );

    if (edges.rows.some((edge) => edge.taskId === taskId && edge.dependsOnTaskId === prerequisiteId)) {
      throw new HttpError(409, "This dependency already exists");
    }
    if (wouldCreateCycle(edges.rows, taskId, prerequisiteId)) {
      throw new HttpError(
        409,
        `This would create a circular dependency: "${prerequisite.title}" already waits for "${task.title}", directly or through other tasks`,
      );
    }
    if (task.status !== "todo" && prerequisite.status !== "done") {
      throw new HttpError(
        409,
        `"${task.title}" has already started, so it can only get prerequisites that are done. "${prerequisite.title}" is not done yet.`,
      );
    }

    await db.query("INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES ($1, $2)", [
      taskId,
      prerequisiteId,
    ]);
    return getTask(db, taskId);
  });
}

/** Stops `taskId` waiting for `prerequisiteId`. Returns the updated task. */
export async function removeDependency(agencyId: number, taskId: number, prerequisiteId: number): Promise<Task> {
  return withTransaction(async (db) => {
    await findTaskAndLockClient(db, agencyId, taskId);

    // Removing a dependency can only unblock tasks, never break a rule.
    const deleted = await db.query(
      "DELETE FROM task_dependencies WHERE task_id = $1 AND depends_on_task_id = $2",
      [taskId, prerequisiteId],
    );
    if (deleted.rowCount === 0) {
      throw new HttpError(404, "Dependency not found");
    }
    return getTask(db, taskId);
  });
}
