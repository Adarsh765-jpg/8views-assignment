// Overdue-task dashboard: a few counts, then the overdue tasks grouped by client.
// Useful for an agency because it answers "what is late, and for which client?"
// across every project at once, instead of opening each client one by one.

import { useEffect, useState } from "react";
import { Link } from "react-router";
import { errorMessage, getDashboard } from "../api";
import { EmptyView, ErrorView, LoadingView } from "../components/StatusViews";
import { formatDueDate } from "../format";
import { TASK_STATUS_LABELS, type Dashboard } from "../types";

export function DashboardPage() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let ignore = false;
    setError(null);
    getDashboard()
      .then((loaded) => {
        if (!ignore) setDashboard(loaded);
      })
      .catch((err) => {
        if (!ignore) setError(errorMessage(err));
      });
    return () => {
      ignore = true;
    };
  }, [reloadCount]);

  if (error) {
    return <ErrorView message={error} onRetry={() => setReloadCount((count) => count + 1)} />;
  }
  if (dashboard === null) {
    return <LoadingView label="Loading dashboard…" />;
  }

  return (
    <main>
      <h1 className="mb-1 text-2xl font-semibold">Dashboard</h1>
      <p className="mb-4 text-sm text-slate-600">
        Today is {formatDueDate(dashboard.today)} ({dashboard.timeZone}). A task is overdue when its due date is
        before today, it is not done, and its client is not archived.
      </p>

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Active clients" value={dashboard.activeClients} />
        <Stat label="Outstanding tasks" value={dashboard.outstandingTasks} />
        <Stat label="Overdue tasks" value={dashboard.overdueTasks} highlight={dashboard.overdueTasks > 0} />
      </div>

      <h2 className="mb-2 text-lg font-semibold">Overdue tasks by client</h2>
      {dashboard.overdueByClient.length === 0 ? (
        <EmptyView message="Nothing is overdue." />
      ) : (
        <>
          {dashboard.listedOverdueTasks < dashboard.overdueTasks && (
            <p className="mb-2 text-sm text-slate-600">
              Showing the {dashboard.listedOverdueTasks.toLocaleString("en")} most overdue of{" "}
              {dashboard.overdueTasks.toLocaleString("en")} overdue tasks.
            </p>
          )}
          <div className="space-y-4">
            {dashboard.overdueByClient.map((group) => (
              <section key={group.clientId} className="rounded-lg border border-slate-200 bg-white">
                <h3 className="border-b border-slate-200 px-4 py-2 font-semibold">
                  <Link to={`/clients/${group.clientId}`} className="text-blue-700 hover:underline">
                    {group.clientName}
                  </Link>
                  <span className="ml-2 text-sm font-normal text-slate-500">
                    {group.tasks.length} overdue
                  </span>
                </h3>
                <ul className="divide-y divide-slate-100">
                  {group.tasks.map((task) => (
                    <li key={task.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-sm">
                      <span className="flex-1 font-medium">{task.title}</span>
                      <span className="text-slate-600">{TASK_STATUS_LABELS[task.status]}</span>
                      <span className="text-slate-600">Due {formatDueDate(task.dueDate)}</span>
                      <span className="rounded-full bg-red-50 px-2 py-0.5 font-semibold text-red-700">
                        {task.daysOverdue} {task.daysOverdue === 1 ? "day" : "days"} late
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </main>
  );
}

function Stat({ label, value, highlight = false }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="text-sm text-slate-600">{label}</div>
      <div className={`mt-1 text-3xl font-semibold ${highlight ? "text-red-700" : "text-slate-900"}`}>
        {value.toLocaleString("en")}
      </div>
    </div>
  );
}
