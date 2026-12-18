// One client's page: its details, its tasks, adding a task and changing task status.

import { type FormEvent, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ApiError, createTask, errorMessage, getClient, listTasks, updateTaskStatus } from "../api";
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

  // Replace one task in the list with the updated version from the server.
  function replaceTask(updated: Task) {
    setTasks((current) => (current ?? []).map((task) => (task.id === updated.id ? updated : task)));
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
            <TaskRow key={task.id} task={task} readOnly={isArchived} onUpdated={replaceTask} />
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

function TaskRow({ task, readOnly, onUpdated }: { task: Task; readOnly: boolean; onUpdated: (task: Task) => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStatusChange(status: TaskStatus) {
    setSaving(true);
    setError(null);
    try {
      onUpdated(await updateTaskStatus(task.id, status));
    } catch (err) {
      // The dropdown shows task.status, which was not changed, so it snaps back
      // to the real value; the error explains why.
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
        <span className="text-sm text-slate-600">Due {formatDueDate(task.dueDate)}</span>
        <select
          value={task.status}
          onChange={(event) => handleStatusChange(event.target.value as TaskStatus)}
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
