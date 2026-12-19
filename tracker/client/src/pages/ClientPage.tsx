// One client's page: its details, its tasks, adding tasks, changing task status
// and managing which tasks wait for which (dependencies).

import { type FormEvent, useEffect, useRef, useState } from "react";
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
import { cardClass, focusRing, inputClass, pageTitleClass, primaryButtonClass, secondaryButtonClass } from "../ui";
import { ClientStatusBadge } from "./ClientsPage";

export function ClientPage() {
  const { id = "" } = useParams();
  const [client, setClient] = useState<Client | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);

  // Numbers every task-list reload. Only the newest one may update the list, so
  // a slow, older response (or one for the client we just navigated away from)
  // never overwrites newer data. Works like the counter on the clients page.
  const latestTasksRequest = useRef(0);

  useEffect(() => {
    let ignore = false;
    latestTasksRequest.current++; // a reload still running for the previous client is now ignored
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
    const requestNumber = ++latestTasksRequest.current;
    const loaded = await listTasks(id);
    if (requestNumber === latestTasksRequest.current) setTasks(loaded);
  }

  // Add a new task and keep the list ordered by due date, like the server does.
  function addTask(created: Task) {
    setTasks((current) =>
      [...(current ?? []), created].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id - b.id),
    );
    // A reload that started before this task existed would remove it again when
    // it arrives. Starting a new one makes that old one be ignored.
    reloadTasks().catch(() => {}); // the new task is already shown; nothing to report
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
  const [pendingStatus, setPendingStatus] = useState<TaskStatus | null>(null); // shown while saving
  const [prerequisiteToAdd, setPrerequisiteToAdd] = useState("");
  const pickerRef = useRef<HTMLSelectElement>(null);

  // When fresh data arrives (any successful change reloads the list), an old
  // error such as "blocked until X is done" may no longer be true, so hide it.
  useEffect(() => {
    setError(null);
  }, [task]);

  const prerequisites = allTasks.filter((other) => task.dependsOn.includes(other.id));
  // Tasks this one could start waiting for: not itself and not already a prerequisite.
  // (Cycles are checked by the server, which explains the problem if there is one.)
  const candidates = allTasks.filter((other) => other.id !== task.id && !task.dependsOn.includes(other.id));

  // Runs one change, then reloads the list. Returns true if the change was saved.
  // If the change is refused, the list is unchanged and the server's message is shown.
  // If it was saved but the reload fails, say exactly that, so nobody retries a saved change.
  async function change(action: () => Promise<unknown>): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
      return false;
    }
    try {
      await onChanged();
    } catch {
      setError("Saved, but the list could not be refreshed. Reload the page to see the latest.");
    }
    setSaving(false);
    return true;
  }

  async function changeStatus(status: TaskStatus) {
    setPendingStatus(status);
    await change(() => updateTaskStatus(task.id, status));
    setPendingStatus(null);
  }

  async function addPrerequisite() {
    if (await change(() => addDependency(task.id, Number(prerequisiteToAdd)))) {
      setPrerequisiteToAdd("");
    }
  }

  async function removePrerequisite(prerequisiteId: number) {
    await change(() => removeDependency(task.id, prerequisiteId));
    pickerRef.current?.focus(); // the × button is gone; keep keyboard focus in this row
  }

  const shownStatus = pendingStatus ?? task.status;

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
        {/* Three buttons instead of a dropdown: a dropdown saves on every arrow-key
            step in some browsers, so a keyboard user would save statuses by accident. */}
        <div
          role="group"
          aria-label={`Status of ${task.title}`}
          className="inline-flex rounded-lg border border-line-strong bg-white p-0.5 shadow-xs"
        >
          {(Object.entries(TASK_STATUS_LABELS) as [TaskStatus, string][]).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={shownStatus === value}
              // aria-disabled (not disabled) while saving keeps keyboard focus on the button.
              disabled={readOnly}
              aria-disabled={saving || undefined}
              onClick={() => !saving && shownStatus !== value && changeStatus(value)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${focusRing} ${
                shownStatus === value ? "bg-ink text-white" : "text-ink-soft hover:bg-sidebar hover:text-ink"
              } disabled:cursor-not-allowed`}
            >
              {label}
            </button>
          ))}
        </div>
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
                  onClick={() => removePrerequisite(prerequisite.id)}
                  disabled={saving}
                  aria-label={`Stop ${task.title} waiting for ${prerequisite.title}`}
                  className={`-mr-1.5 ml-0.5 grid h-5 w-5 place-items-center rounded-full text-sm leading-none hover:bg-black/10 ${focusRing}`}
                >
                  ×
                </button>
              )}
            </span>
          ))}
          {!readOnly && candidates.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              {/* Choosing only selects; the Add button saves (no accidental saves while arrowing). */}
              <select
                ref={pickerRef}
                value={prerequisiteToAdd}
                onChange={(event) => setPrerequisiteToAdd(event.target.value)}
                disabled={saving}
                aria-label={`Add a task that ${task.title} waits for`}
                className={`rounded-full border border-dashed border-line-strong bg-white px-2.5 py-0.5 text-xs text-ink-soft hover:border-accent hover:text-accent ${focusRing}`}
              >
                <option value="">+ Add a task it waits for…</option>
                {candidates.map((other) => (
                  <option key={other.id} value={other.id}>
                    {other.title}
                  </option>
                ))}
              </select>
              {prerequisiteToAdd !== "" && (
                <button onClick={addPrerequisite} disabled={saving} className={`${secondaryButtonClass} px-2.5 py-0.5 text-xs`}>
                  {saving ? "Adding…" : "Add"}
                </button>
              )}
            </span>
          )}
        </div>
      )}
      <InlineError message={error} />
    </li>
  );
}
