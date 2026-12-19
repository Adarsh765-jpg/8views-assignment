// One client's page: its details, its tasks, adding tasks, changing task status
// and managing which tasks wait for which (dependencies).

import { type FormEvent, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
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
import { Bone, EmptyView, ErrorView, InlineError, SkeletonView } from "../components/StatusViews";
import { useToast } from "../components/Toast";
import { describeDue, type DueTone, formatDueDate, todayIn } from "../format";
import { flashGreen, pop, usePresence } from "../motion";
import { TASK_STATUS_LABELS, type Client, type Task, type TaskStatus } from "../types";
import {
  cardClass,
  focusRing,
  inputClass,
  pageClass,
  pageTitleClass,
  primaryButtonClass,
  secondaryButtonClass,
  staggerStyle,
} from "../ui";
import { useSlidingIndicator } from "../useSlidingIndicator";
import { usePageTitle } from "../usePageTitle";
import { ClientStatusBadge } from "./ClientsPage";

/** `timeZone` is the server's APP_TIMEZONE: "today" here matches the dashboard's. */
export function ClientPage({ timeZone }: { timeZone: string }) {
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
  const today = useToday(timeZone);
  usePageTitle(client?.name ?? (notFound ? "Client not found" : null));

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
      <main className={pageClass}>
        {backLink}
        <div className="mt-4">
          <EmptyView message="Client not found. It may not exist, or you may not have access to it." />
        </div>
      </main>
    );
  }
  if (error) {
    return (
      <main className={pageClass}>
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
        <ClientPageSkeleton />
      </main>
    );
  }

  const isArchived = client.archivedAt !== null;
  const doneCount = tasks.filter((task) => task.status === "done").length;
  const openCount = tasks.length - doneCount;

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
    <main className={pageClass}>
      {backLink}
      <div className="mt-4 mb-6 flex items-center gap-4">
        <ClientAvatar id={client.id} name={client.name} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className={pageTitleClass}>{client.name}</h1>
            <ClientStatusBadge status={client.status} />
          </div>
          <p className="mt-0.5 text-sm text-ink-muted">
            {tasks.length} {tasks.length === 1 ? "task" : "tasks"} · {openCount} still open
          </p>
          {tasks.length > 0 && <Progress done={doneCount} total={tasks.length} />}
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
          {tasks.map((task, index) => (
            <TaskRow
              key={task.id}
              index={index}
              task={task}
              allTasks={tasks}
              today={today}
              readOnly={isArchived}
              onChanged={reloadTasks}
            />
          ))}
        </ul>
      )}
    </main>
  );
}

/** "2 of 3 done" with a thin bar. */
function Progress({ done, total }: { done: number; total: number }) {
  const percent = Math.round((done / total) * 100);
  // Start empty and fill up once the page is shown (the width has a CSS transition).
  const [shownPercent, setShownPercent] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShownPercent(percent));
    return () => cancelAnimationFrame(frame);
  }, [percent]);
  return (
    <div className="mt-2.5 flex max-w-xs items-center gap-3">
      <div
        role="progressbar"
        aria-label="Tasks done"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={`${done} of ${total} done`}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"
      >
        <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${shownPercent}%` }} />
      </div>
      <span className="text-xs font-medium whitespace-nowrap text-ink-soft">
        {done} of {total} done
      </span>
    </div>
  );
}

/** Grey shapes in the layout of the client page, shown while it loads. */
function ClientPageSkeleton() {
  return (
    <SkeletonView label="Loading client…">
      <div className="mt-4 mb-6 flex items-center gap-4">
        <Bone className="h-12 w-12 rounded-xl" />
        <div className="space-y-2.5">
          <Bone className="h-7 w-56" />
          <Bone className="h-3.5 w-32" />
        </div>
      </div>
      <Bone className="h-[70px] w-full rounded-xl" />
      <div className="mt-11 space-y-3">
        {[1, 2, 3].map((row) => (
          <Bone key={row} className="h-[86px] w-full rounded-xl" />
        ))}
      </div>
    </SkeletonView>
  );
}

function NewTaskForm({ clientId, onCreated }: { clientId: number; onCreated: (task: Task) => void }) {
  const showToast = useToast();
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
      showToast(`Added "${created.title}"`);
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

const DUE_TONE_CLASS: Record<DueTone, string> = {
  late: "font-semibold text-orange-700",
  soon: "font-medium text-ink",
  normal: "text-ink-muted",
};

function TaskRow({
  index,
  task,
  allTasks,
  today,
  readOnly,
  onChanged,
}: {
  index: number;
  task: Task;
  allTasks: Task[];
  today: string;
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
  // (Only when THIS task changes: another row's reload must not hide this row's error.)
  const dependsOnKey = task.dependsOn.join(",");
  useEffect(() => {
    setError(null);
  }, [task.status, task.blocked, dependsOnKey]);

  // Keep showing the chosen status until the list shows it too. The reload this
  // row started may be overtaken by a newer one (another row's change), so the
  // old status could otherwise flash back for a moment.
  useEffect(() => {
    if (pendingStatus === task.status) setPendingStatus(null);
  }, [pendingStatus, task.status]);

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
    flushSync(() => setSaving(false)); // apply now, so the caller can move focus to an enabled control
    return true;
  }

  async function changeStatus(status: TaskStatus) {
    setPendingStatus(status);
    if (!(await change(() => updateTaskStatus(task.id, status)))) setPendingStatus(null); // refused: show the real status
  }

  async function addPrerequisite() {
    if (await change(() => addDependency(task.id, Number(prerequisiteToAdd)))) {
      setPrerequisiteToAdd("");
      pickerRef.current?.focus(); // the Add button is gone; keep keyboard focus in this row
    }
  }

  async function removePrerequisite(prerequisiteId: number) {
    await change(() => removeDependency(task.id, prerequisiteId));
    pickerRef.current?.focus(); // the × button is gone; keep keyboard focus in this row
  }

  const shownStatus = pendingStatus ?? task.status;
  const due = describeDue(task.dueDate, today, task.status === "done");

  return (
    // Same look as cardClass, but an overdue task gets a soft orange background.
    <li
      style={staggerStyle(index)}
      className={`stagger-in rounded-xl border border-l-4 border-line px-4 py-3 shadow-xs transition-colors ${stripeClass(task)} ${
        due.tone === "late" ? "bg-orange-50/70" : "bg-white"
      }`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`min-w-40 flex-1 text-sm font-semibold ${task.status === "done" ? "text-ink-muted line-through" : "text-ink"}`}
        >
          {task.title}
        </span>
        <BlockedBadge blocked={task.blocked} />
        {/* The words first ("Due in 3 days"), then the exact date in small grey text:
            visible to everyone, also on phones, where there is no hover. */}
        <time dateTime={task.dueDate} className={`text-sm ${DUE_TONE_CLASS[due.tone]}`}>
          {due.text}
          {!due.text.includes(formatDueDate(task.dueDate)) && (
            <span className="ml-1.5 text-xs text-ink-muted">· {formatDueDate(task.dueDate)}</span>
          )}
        </time>
        <StatusPicker
          taskTitle={task.title}
          status={shownStatus}
          readOnly={readOnly}
          saving={saving}
          onChoose={changeStatus}
        />
      </div>

      {(prerequisites.length > 0 || !readOnly) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-ink-muted">{prerequisites.length > 0 ? "Waits for:" : "Waits for nothing."}</span>
          {prerequisites.map((prerequisite) => (
            <PrerequisiteChip
              key={prerequisite.id}
              prerequisite={prerequisite}
              waitingTitle={task.title}
              canRemove={!readOnly}
              disabled={saving}
              onRemove={() => removePrerequisite(prerequisite.id)}
            />
          ))}
          {/* max-w-full / min-w-0 / max-w-56: a long task title in the options must not make the
              dropdown wider than the card (it would push the page sideways on phones). */}
          {!readOnly && candidates.length > 0 && (
            <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
              {/* Choosing only selects; the Add button saves (no accidental saves while arrowing). */}
              <select
                ref={pickerRef}
                value={prerequisiteToAdd}
                onChange={(event) => setPrerequisiteToAdd(event.target.value)}
                disabled={saving}
                aria-label={`Add a task that ${task.title} waits for`}
                className={`max-w-56 min-w-0 truncate rounded-full border border-dashed border-line-strong bg-white px-2.5 py-0.5 text-xs text-ink-soft hover:border-accent hover:text-accent sm:max-w-xs ${focusRing}`}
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

const STATUS_ORDER: TaskStatus[] = ["todo", "in_progress", "done"];

/**
 * To do / In progress / Done as three buttons with one dark pill that slides to
 * the chosen status. Three buttons instead of a dropdown: a dropdown saves on
 * every arrow-key step in some browsers, so a keyboard user would save by accident.
 */
function StatusPicker({
  taskTitle,
  status,
  readOnly,
  saving,
  onChoose,
}: {
  taskTitle: string;
  status: TaskStatus;
  readOnly: boolean;
  saving: boolean;
  onChoose: (status: TaskStatus) => void;
}) {
  const { containerRef, indicatorStyle, indicatorClass } = useSlidingIndicator<HTMLDivElement>(STATUS_ORDER.indexOf(status));
  const pillRef = useRef<HTMLSpanElement>(null);
  const previousStatus = useRef(status);

  // A small pop when a task becomes done (after the slide), never on first load.
  useEffect(() => {
    if (status === "done" && previousStatus.current !== "done") pop(pillRef.current, 150);
    previousStatus.current = status;
  }, [status]);

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label={`Status of ${taskTitle}`}
      className="relative inline-flex rounded-lg border border-line-strong bg-white p-0.5 shadow-xs"
    >
      <span
        ref={pillRef}
        aria-hidden="true"
        style={indicatorStyle}
        className={`absolute rounded-md ${status === "done" ? "bg-emerald-600" : "bg-ink"} ${indicatorClass}`}
      />
      {STATUS_ORDER.map((value) => (
        <button
          key={value}
          type="button"
          data-indicator-item
          aria-pressed={status === value}
          // aria-disabled (not disabled) while saving keeps keyboard focus on the button.
          disabled={readOnly}
          aria-disabled={saving || undefined}
          onClick={() => !saving && status !== value && onChoose(value)}
          className={`relative rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-200 ${focusRing} ${
            status === value ? "text-white" : "text-ink-soft hover:text-ink"
          } disabled:cursor-not-allowed`}
        >
          {TASK_STATUS_LABELS[value]}
        </button>
      ))}
    </div>
  );
}

/** The amber "Blocked" badge; it fades out when the task stops being blocked. */
function BlockedBadge({ blocked }: { blocked: boolean }) {
  const { rendered, leaving } = usePresence(blocked);
  if (!rendered) return null;
  return (
    <span
      className={`rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-600/20 ring-inset ${
        leaving ? "motion-safe:animate-fade-out" : ""
      }`}
    >
      Blocked
    </span>
  );
}

/** One "Waits for" chip. It flashes green at the moment its task becomes done. */
function PrerequisiteChip({
  prerequisite,
  waitingTitle,
  canRemove,
  disabled,
  onRemove,
}: {
  prerequisite: Task;
  waitingTitle: string;
  canRemove: boolean;
  disabled: boolean;
  onRemove: () => void;
}) {
  const chipRef = useRef<HTMLSpanElement>(null);
  const done = prerequisite.status === "done";
  const wasDone = useRef(done);
  useEffect(() => {
    if (done && !wasDone.current) flashGreen(chipRef.current);
    wasDone.current = done;
  }, [done]);

  return (
    <span
      ref={chipRef}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ring-1 ring-inset transition-colors duration-300 ${
        done ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15" : "bg-amber-50 text-amber-800 ring-amber-600/20"
      }`}
    >
      {done ? "✓" : "○"} {prerequisite.title}
      {canRemove && (
        <button
          onClick={onRemove}
          disabled={disabled}
          aria-label={`Stop ${waitingTitle} waiting for ${prerequisite.title}`}
          className={`-mr-1.5 ml-0.5 grid h-5 w-5 place-items-center rounded-full text-sm leading-none hover:bg-black/10 ${focusRing}`}
        >
          ×
        </button>
      )}
    </span>
  );
}

/** Today's date in the agency's time zone. Checks every minute, so a page left open past midnight moves on. */
function useToday(timeZone: string): string {
  const [today, setToday] = useState(() => todayIn(timeZone));
  useEffect(() => {
    setToday(todayIn(timeZone));
    const timer = setInterval(() => setToday(todayIn(timeZone)), 60_000);
    return () => clearInterval(timer);
  }, [timeZone]);
  return today;
}
