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
}
