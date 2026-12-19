// Every call to the backend goes through apiRequest, so errors are handled in one place.

import type { Client, ClientStatus, Dashboard, Task, TaskStatus, User } from "./types";

/** An API failure with a message that is safe to show to the user. */
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function apiRequest<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {
    // Required by the server's CSRF protection on requests that change data.
    "X-Requested-With": "tracker",
  };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let response: Response;
  try {
    // The login cookie is sent automatically: the API is on the same origin as this page.
    response = await fetch(`/api${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    // fetch only throws when no response arrived at all (offline, server down).
    throw new ApiError(0, "Cannot reach the server. Check your connection and try again.");
  }

  const data = await response.json().catch(() => null);

  // Not logged in, or the 8-hour login expired: tell the app to show the login page.
  // Not for the login request (401 there means a wrong password), and not for the
  // startup check /auth/me (401 there just means nobody is logged in yet).
  if (response.status === 401 && path !== "/auth/login" && path !== "/auth/me") {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }

  if (!response.ok) {
    // Our API always sends { error: { message } }. If it is missing, the API
    // itself is probably down (the dev proxy answers instead).
    const message = data?.error?.message ?? "The server is not responding. Please try again in a moment.";
    throw new ApiError(response.status, message);
  }

  return data as T;
}

export function getDashboard(): Promise<Dashboard> {
  return apiRequest<Dashboard>("/dashboard");
}

/** Fired on window when any request gets a 401; the App then shows the login page. */
export const SESSION_EXPIRED_EVENT = "tracker:session-expired";

// ---- Login ----

export function login(email: string, password: string): Promise<{ user: User }> {
  return apiRequest<{ user: User }>("/auth/login", { method: "POST", body: { email, password } });
}

export function logout(): Promise<void> {
  return apiRequest<void>("/auth/logout", { method: "POST" });
}

/** The logged-in user, or null if nobody is logged in. */
export async function getCurrentUser(): Promise<User | null> {
  try {
    const { user } = await apiRequest<{ user: User }>("/auth/me");
    return user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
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

/** Makes taskId wait for dependsOnTaskId (a task of the same client). */
export function addDependency(taskId: number, dependsOnTaskId: number): Promise<Task> {
  return apiRequest<Task>(`/tasks/${taskId}/dependencies`, { method: "POST", body: { dependsOnTaskId } });
}

export function removeDependency(taskId: number, dependsOnTaskId: number): Promise<Task> {
  return apiRequest<Task>(`/tasks/${taskId}/dependencies/${dependsOnTaskId}`, { method: "DELETE" });
}
