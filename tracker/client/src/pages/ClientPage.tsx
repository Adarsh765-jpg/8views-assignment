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
import { ClientAvatar } from "../components/ClientAvatar";
import { EmptyView, ErrorView, InlineError, LoadingView } from "../components/StatusViews";
import { formatDueDate } from "../format";
import { TASK_STATUS_LABELS, type Client, type Task, type TaskStatus } from "../types";
import { cardClass, inputClass, pageTitleClass, primaryButtonClass } from "../ui";
import { ClientStatusBadge } from "./ClientsPage";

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
    <Link to="/" className="text-sm font-medium text-ink-muted hover:text-accent">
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
  const openCount = tasks.filter((task) => task.status !== "done").length;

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
      <div className="mt-4 mb-6 flex items-center gap-4">
        <ClientAvatar id={client.id} name={client.name} size="lg" />
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className={pageTitleClass}>{client.name}</h1>
            <ClientStatusBadge status={client.status} />
          </div>
          <p className="mt-0.5 text-sm text-ink-muted">
            {tasks.length} {tasks.length === 1 ? "task" : "tasks"} · {openCount} still open
          </p>
        </div>
      </div>

      {isArchived && (
        <p className="mb-6 rounded-xl border border-line-strong bg-sidebar px-4 py-3 text-sm text-ink-soft">
          This client is archived. Its tasks are shown read-only.
        </p>
      )}

      {!isArchived && <NewTaskForm clientId={client.id} onCreated={addTask} />}

      <h2 className="mt-8 mb-3 text-sm font-semibold tracking-wide text-ink-muted uppercase">Tasks</h2>
      {tasks.length === 0 ? (
        <EmptyView message={isArchived ? "This client had no tasks." : "No tasks yet. Add the first one above."} />
      ) : (
        <ul className="space-y-3">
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
    <form onSubmit={handleSubmit} className={`${cardClass} p-4`}>
      <div className="flex flex-wrap gap-3">
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="New task title"
          aria-label="New task title"
          className={`${inputClass} min-w-48 flex-1`}
        />
        <input
          type="date"
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
          aria-label="Due date"
          className={inputClass}
        />
        <button type="submit" disabled={saving} className={primaryButtonClass}>
          {saving ? "Adding…" : "Add task"}
        </button>
      </div>
      <InlineError message={error} />
    </form>
  );
}

// The coloured strip on the left of each task card.
function stripeClass(task: Task): string {
  if (task.status === "done") return "border-l-emerald-400";
  if (task.blocked) return "border-l-amber-400";
  if (task.status === "in_progress") return "border-l-accent";
  return "border-l-line-strong";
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
    <li className={`${cardClass} border-l-4 px-4 py-3 ${stripeClass(task)}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`min-w-40 flex-1 text-sm font-semibold ${task.status === "done" ? "text-ink-muted line-through" : "text-ink"}`}
        >
          {task.title}
        </span>
        {task.blocked && (
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-600/20 ring-inset">
            Blocked
          </span>
        )}
        <span className="text-sm text-ink-muted">Due {formatDueDate(task.dueDate)}</span>
        <select
          value={task.status}
          onChange={(event) => change(() => updateTaskStatus(task.id, event.target.value as TaskStatus))}
          disabled={readOnly || saving}
          aria-label={`Status of ${task.title}`}
          className={`${inputClass} py-1.5`}
        >
          {Object.entries(TASK_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {(prerequisites.length > 0 || !readOnly) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-ink-muted">{prerequisites.length > 0 ? "Waits for:" : "Waits for nothing."}</span>
          {prerequisites.map((prerequisite) => (
            <span
              key={prerequisite.id}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ring-1 ring-inset ${
                prerequisite.status === "done"
                  ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15"
                  : "bg-amber-50 text-amber-800 ring-amber-600/20"
              }`}
            >
              {prerequisite.status === "done" ? "✓" : "○"} {prerequisite.title}
              {!readOnly && (
                <button
                  onClick={() => change(() => removeDependency(task.id, prerequisite.id))}
                  disabled={saving}
                  aria-label={`Stop ${task.title} waiting for ${prerequisite.title}`}
                  className="ml-0.5 rounded-full px-1 text-current opacity-60 hover:opacity-100"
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
              className="rounded-full border border-dashed border-line-strong bg-white px-2.5 py-0.5 text-xs text-ink-soft hover:border-accent hover:text-accent focus:border-accent focus:outline-none"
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
