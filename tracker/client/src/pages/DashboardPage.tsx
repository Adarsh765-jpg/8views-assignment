// Overdue-task dashboard: a few counts, then the overdue tasks grouped by client.
// Useful for an agency because it answers "what is late, and for which client?"
// across every project at once, instead of opening each client one by one.

import { useEffect, useState } from "react";
import { Link } from "react-router";
import { errorMessage, getDashboard } from "../api";
import { ClientAvatar } from "../components/ClientAvatar";
import { Bone, EmptyView, ErrorView, SkeletonView } from "../components/StatusViews";
import { formatDueDate } from "../format";
import { TASK_STATUS_LABELS, type Dashboard } from "../types";
import { cardClass, linkClass, pageClass, pageTitleClass, staggerStyle } from "../ui";
import { usePageTitle } from "../usePageTitle";

export function DashboardPage() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  usePageTitle("Dashboard");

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
    return <DashboardSkeleton />;
  }

  return (
    <main className={pageClass}>
      <h1 className={pageTitleClass}>Dashboard</h1>
      <p className="mt-1 mb-6 text-sm text-ink-muted">
        Today is {formatDueDate(dashboard.today)} ({dashboard.timeZone}). A task is overdue when its due date is
        before today, it is not done, and its client is not archived.
      </p>

      <div className="mb-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label="Active clients" value={dashboard.activeClients} />
        <Stat label="Outstanding tasks" value={dashboard.outstandingTasks} />
        <Stat label="Overdue tasks" value={dashboard.overdueTasks} highlight={dashboard.overdueTasks > 0} />
      </div>

      <h2 className="mb-3 text-sm font-semibold tracking-wide text-ink-muted uppercase">Overdue tasks by client</h2>
      {dashboard.overdueByClient.length === 0 ? (
        <EmptyView message="Nothing is overdue." />
      ) : (
        <>
          {dashboard.listedOverdueTasks < dashboard.overdueTasks && (
            <p className="mb-3 text-sm text-ink-muted">
              Showing the {dashboard.listedOverdueTasks.toLocaleString("en")} most overdue of{" "}
              {dashboard.overdueTasks.toLocaleString("en")} overdue tasks.
            </p>
          )}
          <div className="space-y-4">
            {dashboard.overdueByClient.map((group, index) => (
              <section key={group.clientId} style={staggerStyle(index)} className={`${cardClass} stagger-in overflow-hidden`}>
                <h3 className="flex items-center gap-3 border-b border-line bg-paper px-4 py-2.5 text-sm">
                  <ClientAvatar id={group.clientId} name={group.clientName} />
                  <Link to={`/clients/${group.clientId}`} className={linkClass}>
                    {group.clientName}
                  </Link>
                  <span className="text-xs font-normal text-ink-muted">{group.tasks.length} overdue</span>
                </h3>
                <ul className="divide-y divide-line">
                  {group.tasks.map((task) => (
                    <li key={task.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                      <span className="min-w-40 flex-1 font-medium text-ink">{task.title}</span>
                      <span className="text-ink-muted">{TASK_STATUS_LABELS[task.status]}</span>
                      <span className="text-ink-muted">Due {formatDueDate(task.dueDate)}</span>
                      <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-700 ring-1 ring-orange-600/20 ring-inset">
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
    <div className={`${cardClass} p-5`}>
      <div className="text-sm text-ink-muted">{label}</div>
      <div className={`mt-2 text-4xl font-semibold tracking-tight tabular-nums ${highlight ? "text-orange-700" : "text-ink"}`}>
        {value.toLocaleString("en")}
      </div>
    </div>
  );
}

/** Grey shapes in the layout of the dashboard, shown while it loads. */
function DashboardSkeleton() {
  return (
    <SkeletonView label="Loading dashboard…">
      <Bone className="h-8 w-48" />
      <Bone className="mt-3 mb-6 h-3.5 w-full max-w-xl" />
      <div className="mb-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((tile) => (
          <Bone key={tile} className="h-[110px] rounded-xl" />
        ))}
      </div>
      <div className="space-y-4">
        {[1, 2].map((group) => (
          <Bone key={group} className="h-28 rounded-xl" />
        ))}
      </div>
    </SkeletonView>
  );
}
