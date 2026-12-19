// Shapes of the data the API returns.

export type ClientStatus = "active" | "paused";
export type TaskStatus = "todo" | "in_progress" | "done";

export interface Client {
  id: number;
  name: string;
  status: ClientStatus;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: number;
  clientId: number;
  title: string;
  dueDate: string; // "YYYY-MM-DD"
  status: TaskStatus;
  dependsOn: number[]; // ids of the tasks this one waits for
  blocked: boolean; // true while any of those is not done
  createdAt: string;
  updatedAt: string;
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
};

export interface User {
  id: number;
  email: string;
  agencyId: number;
  agencyName: string;
  timeZone: string; // the server's APP_TIMEZONE, used to work out "today"
}

export interface OverdueTask {
  id: number;
  title: string;
  dueDate: string;
  status: TaskStatus;
  daysOverdue: number;
}

export interface Dashboard {
  today: string; // "YYYY-MM-DD" in the server's time zone
  timeZone: string;
  activeClients: number;
  outstandingTasks: number;
  overdueTasks: number;
  overdueByClient: { clientId: number; clientName: string; tasks: OverdueTask[] }[];
  listedOverdueTasks: number;
}
