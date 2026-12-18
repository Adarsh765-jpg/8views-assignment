// Every call to the backend goes through apiRequest, so errors are handled in one place.

import type { Client, ClientStatus, Task, TaskStatus } from "./types";

/** An API failure with a message that is safe to show to the user. */
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function apiRequest<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? "GET",
      headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    // fetch only throws when no response arrived at all (offline, server down).
    throw new ApiError(0, "Cannot reach the server. Check your connection and try again.");
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    // Our API always sends { error: { message } }. If it is missing, the API
    // itself is probably down (the dev proxy answers instead).
    const message = data?.error?.message ?? "The server is not responding. Please try again in a moment.";
    throw new ApiError(response.status, message);
  }

  return data as T;
}

/** The message to show for any error caught in a component. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something unexpected went wrong.";
}

// ---- Clients ----

export interface ClientPage {
  items: Client[];
  nextCursor: string | null; // send back to get the next page; null = no more pages
}

export function listClients(search: string, cursor?: string): Promise<ClientPage> {
  const query = new URLSearchParams();
  if (search) query.set("search", search);
  if (cursor) query.set("cursor", cursor);
  const queryText = query.toString();
  return apiRequest<ClientPage>(`/clients${queryText ? `?${queryText}` : ""}`);
}

export function getClient(id: string): Promise<Client> {
  return apiRequest<Client>(`/clients/${encodeURIComponent(id)}`);
}

export function createClient(input: { name: string; status: ClientStatus }): Promise<Client> {
  return apiRequest<Client>("/clients", { method: "POST", body: input });
}

export function updateClient(id: number, changes: { name?: string; status?: ClientStatus }): Promise<Client> {
  return apiRequest<Client>(`/clients/${id}`, { method: "PATCH", body: changes });
}

export function archiveClient(id: number): Promise<Client> {
  return apiRequest<Client>(`/clients/${id}/archive`, { method: "POST" });
}

// ---- Tasks ----

export function listTasks(clientId: string): Promise<Task[]> {
  return apiRequest<Task[]>(`/clients/${encodeURIComponent(clientId)}/tasks`);
}

export function createTask(clientId: number, input: { title: string; dueDate: string }): Promise<Task> {
  return apiRequest<Task>(`/clients/${clientId}/tasks`, { method: "POST", body: input });
}

export function updateTaskStatus(taskId: number, status: TaskStatus): Promise<Task> {
  return apiRequest<Task>(`/tasks/${taskId}`, { method: "PATCH", body: { status } });
}
