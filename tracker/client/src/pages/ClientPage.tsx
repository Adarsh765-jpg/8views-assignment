// One client's page: its details, its tasks, adding tasks, changing task status
// and managing which tasks wait for which (dependencies).

import { type FormEvent, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import {
  addDependency,
  ApiError,
  createTask,
  errorMessage,
  getClient,
  listTasks,
  removeDependency,
  updateTaskStatus,
} from "../api";
import { EmptyView, ErrorView, InlineError, LoadingView } from "../components/StatusViews";
import { TASK_STATUS_LABELS, type Client, type Task, type TaskStatus } from "../types";
import { ClientStatusBadge } from "./ClientsPage";

const inputClass = "rounded-md border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none";
const buttonClass = "rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-50";

export function ClientPage() {
  const { id = "" } = useParams();
  const [client, setClient] = useState<Client | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let ignore = false;
    setClient(null); // don't keep showing the previous client while loading
    setTasks(null);
    setError(null);
    setNotFound(false);

    // Load the client and its tasks at the same time.
    Promise.all([getClient(id), listTasks(id)])
      .then(([loadedClient, loadedTasks]) => {
        if (ignore) return;
        setClient(loadedClient);
        setTasks(loadedTasks);
      })
      .catch((err) => {
        if (ignore) return;
        // 404 = no such client (or another agency's); 400 = an id like "abc".
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
          setNotFound(true);
        } else {
          setError(errorMessage(err));
        }
      });

    return () => {
      ignore = true;
    };
  }, [id, reloadCount]);

  const backLink = (
    <Link to="/" className="text-sm text-blue-700 hover:underline">
      ← All clients
    </Link>
  );

  if (notFound) {
    return (
      <main>
        {backLink}
        <div className="mt-4">
          <EmptyView message="Client not found. It may not exist, or you may not have access to it." />
        </div>
      </main>
    );
  }
  if (error) {
    return (
      <main>
        {backLink}
        <div className="mt-4">
          <ErrorView message={error} onRetry={() => setReloadCount((count) => count + 1)} />
        </div>
      </main>
    );
  }
  if (client === null || tasks === null) {
    return (
      <main>
        {backLink}
        <LoadingView label="Loading client…" />
      </main>
    );
  }

  const isArchived = client.archivedAt !== null;

  // After a status or dependency change, load the list again: one change can
  // block or unblock other tasks too, and the server is the source of truth.
  async function reloadTasks() {
    setTasks(await listTasks(id));
  }

  // Add a new task and keep the list ordered by due date, like the server does.
  function addTask(created: Task) {
    setTasks((current) =>
      [...(current ?? []), created].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id - b.id),
    );
  }

  return (
    <main>
      {backLink}
      <div className="mt-2 mb-4 flex items-center gap-3">
        <h1 className="text-2xl font-semibold">{client.name}</h1>
        <ClientStatusBadge status={client.status} />
      </div>

      {isArchived && (
        <p className="mb-4 rounded-lg border border-slate-300 bg-slate-100 p-3 text-slate-700">
          This client is archived. Its tasks are shown read-only.
        </p>
      )}

      {!isArchived && <NewTaskForm clientId={client.id} onCreated={addTask} />}

      <h2 className="mt-6 mb-2 text-lg font-semibold">Tasks</h2>
      {tasks.length === 0 ? (
        <EmptyView message={isArchived ? "This client had no tasks." : "No tasks yet. Add the first one above."} />
      ) : (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} allTasks={tasks} readOnly={isArchived} onChanged={reloadTasks} />
          ))}
        </ul>
      )}
    </main>
  );
}

function NewTaskForm({ clientId, onCreated }: { clientId: number; onCreated: (task: Task) => void }) {
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await createTask(clientId, { title, dueDate });
      setTitle("");
      setDueDate("");
      onCreated(created);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap gap-3">
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="New task title"
          aria-label="New task title"
          className={`${inputClass} flex-1`}
        />
        <input
          type="date"
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
          aria-label="Due date"
          className={inputClass}
        />
        <button type="submit" disabled={saving} className={buttonClass}>
          {saving ? "Adding…" : "Add task"}
        </button>
      </div>
      <InlineError message={error} />
    </form>
  );
}

function TaskRow({
  task,
  allTasks,
  readOnly,
  onChanged,
}: {
  task: Task;
  allTasks: Task[];
  readOnly: boolean;
  onChanged: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // When fresh data arrives (any successful change reloads the list), an old
  // error such as "blocked until X is done" may no longer be true, so hide it.
  useEffect(() => {
    setError(null);
  }, [task]);

  const prerequisites = allTasks.filter((other) => task.dependsOn.includes(other.id));
  // Tasks this one could start waiting for: not itself and not already a prerequisite.
  // (Cycles are checked by the server, which explains the problem if there is one.)
  const candidates = allTasks.filter((other) => other.id !== task.id && !task.dependsOn.includes(other.id));

  // Runs one change, then reloads the list. On failure the list is unchanged
  // (the dropdowns snap back to the real values) and the server's message is shown.
  async function change(action: () => Promise<unknown>) {
    setSaving(true);
    setError(null);
    try {
      await action();
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`flex-1 font-medium ${task.status === "done" ? "text-slate-400 line-through" : ""}`}>
          {task.title}
        </span>
        {task.blocked && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Blocked</span>
        )}
        <span className="text-sm text-slate-600">Due {formatDueDate(task.dueDate)}</span>
        <select
          value={task.status}
          onChange={(event) => change(() => updateTaskStatus(task.id, event.target.value as TaskStatus))}
          disabled={readOnly || saving}
          aria-label={`Status of ${task.title}`}
          className={`${inputClass} py-1`}
        >
          {Object.entries(TASK_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {(prerequisites.length > 0 || !readOnly) && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-600">{prerequisites.length > 0 ? "Waits for:" : "Waits for nothing."}</span>
          {prerequisites.map((prerequisite) => (
            <span
              key={prerequisite.id}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${
                prerequisite.status === "done"
                  ? "border-green-200 bg-green-50 text-green-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              {prerequisite.status === "done" ? "✓" : "○"} {prerequisite.title}
              {!readOnly && (
                <button
                  onClick={() => change(() => removeDependency(task.id, prerequisite.id))}
                  disabled={saving}
                  aria-label={`Stop ${task.title} waiting for ${prerequisite.title}`}
                  className="ml-1 text-slate-500 hover:text-red-700"
                >
                  ×
                </button>
              )}
            </span>
          ))}
          {!readOnly && candidates.length > 0 && (
            <select
              value=""
              onChange={(event) => change(() => addDependency(task.id, Number(event.target.value)))}
              disabled={saving}
              aria-label={`Add a task that ${task.title} waits for`}
              className="rounded-md border border-slate-300 px-2 py-0.5 text-sm text-slate-600"
            >
              <option value="">+ Add a task it waits for…</option>
              {candidates.map((other) => (
                <option key={other.id} value={other.id}>
                  {other.title}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      <InlineError message={error} />
    </li>
  );
}

/**
 * "2026-03-15" -> "15 Mar 2026". The date is read and formatted in UTC so the
 * viewer's time zone can never move it to a different day.
 */
function formatDueDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}
