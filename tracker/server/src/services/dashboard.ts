// The overdue-task dashboard: a few counts and the overdue tasks grouped by client.

import { withTransaction } from "../db";
import type { TaskStatus } from "./tasks";

/** At most this many overdue tasks are listed (the counts are always exact). */
export const OVERDUE_LIST_LIMIT = 200;

export interface OverdueTask {
  id: number;
  title: string;
  dueDate: string;
  status: TaskStatus;
  daysOverdue: number;
}

export interface OverdueClient {
  clientId: number;
  clientName: string;
  tasks: OverdueTask[];
}

export interface Dashboard {
  today: string; // "YYYY-MM-DD" in the configured time zone
  timeZone: string;
  activeClients: number;
  outstandingTasks: number;
  overdueTasks: number;
  overdueByClient: OverdueClient[]; // most overdue client first
  listedOverdueTasks: number; // how many of overdueTasks are in overdueByClient
}

/**
 * Today's date as "YYYY-MM-DD" in the given time zone.
 * Example: at 2026-03-14 20:00 UTC it is already 2026-03-15 in Asia/Kolkata (UTC+5:30).
 */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/**
 * Overdue = due before today, not done, and the client is not archived.
 * A task due today is not overdue yet.
 */
export async function getDashboard(agencyId: number, today: string, timeZone: string): Promise<Dashboard> {
  // Both queries run in one read-only snapshot, so the counts and the list
  // always describe the same moment, even if a task changes in between.
  return withTransaction(async (db) => {
    await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");

    // count(*) returns a bigint, which pg gives back as text; ::int makes it a number.
    const counts = await db.query<{ activeClients: number; outstandingTasks: number; overdueTasks: number }>(
      `SELECT
         (SELECT count(*)::int FROM clients
           WHERE agency_id = $1 AND archived_at IS NULL AND status = 'active') AS "activeClients",
         (SELECT count(*)::int FROM tasks JOIN clients ON clients.id = tasks.client_id
           WHERE clients.agency_id = $1 AND clients.archived_at IS NULL
             AND tasks.status <> 'done') AS "outstandingTasks",
         (SELECT count(*)::int FROM tasks JOIN clients ON clients.id = tasks.client_id
           WHERE clients.agency_id = $1 AND clients.archived_at IS NULL
             AND tasks.status <> 'done' AND tasks.due_date < $2) AS "overdueTasks"`,
      [agencyId, today],
    );

    // The most overdue tasks first (oldest due date).
    const rows = await db.query<OverdueTask & { clientId: number; clientName: string }>(
      `SELECT tasks.id, tasks.title, tasks.due_date AS "dueDate", tasks.status,
              ($2::date - tasks.due_date) AS "daysOverdue",
              clients.id AS "clientId", clients.name AS "clientName"
         FROM tasks
         JOIN clients ON clients.id = tasks.client_id
        WHERE clients.agency_id = $1 AND clients.archived_at IS NULL
          AND tasks.status <> 'done' AND tasks.due_date < $2
        ORDER BY tasks.due_date, tasks.id
        LIMIT $3`,
      [agencyId, today, OVERDUE_LIST_LIMIT],
    );

    // Group by client. A Map keeps insertion order, so the client with the
    // oldest overdue task comes first, and each client's tasks stay oldest first.
    const byClient = new Map<number, OverdueClient>();
    for (const row of rows.rows) {
      let group = byClient.get(row.clientId);
      if (!group) {
        group = { clientId: row.clientId, clientName: row.clientName, tasks: [] };
        byClient.set(row.clientId, group);
      }
      group.tasks.push({
        id: row.id,
        title: row.title,
        dueDate: row.dueDate,
        status: row.status,
        daysOverdue: row.daysOverdue,
      });
    }

    return {
      today,
      timeZone,
      ...counts.rows[0],
      overdueByClient: [...byClient.values()],
      listedOverdueTasks: rows.rows.length,
    };
  });
}
