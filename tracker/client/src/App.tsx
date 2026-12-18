import { useEffect, useState } from "react";
import { Link, Route, Routes, useLocation } from "react-router";
import { errorMessage, getCurrentUser, logout, SESSION_EXPIRED_EVENT } from "./api";
import { ErrorView, LoadingView } from "./components/StatusViews";
import { ClientPage } from "./pages/ClientPage";
import { ClientsPage } from "./pages/ClientsPage";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";
import type { User } from "./types";

export function App() {
  // undefined = still checking, null = not logged in
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [startupError, setStartupError] = useState<string | null>(null);

  // On first load, ask the server whether the login cookie is still valid.
  useEffect(() => {
    getCurrentUser()
      .then(setUser)
      .catch((err) => setStartupError(errorMessage(err)));
  }, []);

  // Any request that gets a 401 (for example after the 8-hour login expires)
  // sends the user back to the login page.
  useEffect(() => {
    const handleExpired = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired);
  }, []);

  async function handleLogout() {
    try {
      await logout();
    } finally {
      setUser(null);
    }
  }

  if (startupError) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <ErrorView message={startupError} onRetry={() => window.location.reload()} />
      </div>
    );
  }
  if (user === undefined) {
    return <LoadingView label="Loading…" />;
  }
  if (user === null) {
    return <LoginPage onLoggedIn={setUser} />;
  }

  return (
    <div className="min-h-screen md:flex">
      <Sidebar user={user} onLogout={handleLogout} />
      <div className="mx-auto w-full max-w-5xl px-5 py-8 md:px-10 md:py-10">
        <Routes>
          <Route path="/" element={<ClientsPage />} />
          <Route path="/clients/:id" element={<ClientPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>
    </div>
  );
}

/** Left sidebar on wide screens; a bar across the top on small screens. */
function Sidebar({ user, onLogout }: { user: User; onLogout: () => void }) {
  const { pathname } = useLocation();
  const onClientPages = pathname === "/" || pathname.startsWith("/clients/");

  return (
    <aside className="flex items-center gap-2 border-b border-line bg-sidebar px-4 py-3 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:flex-col md:items-stretch md:gap-1 md:border-r md:border-b-0 md:px-3 md:py-5">
      <Link to="/" className="mr-2 flex items-center gap-2 px-2 font-semibold text-ink md:mr-0 md:mb-6">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-ink text-xs font-bold text-white">T</span>
        Tracker
      </Link>

      <NavItem to="/" active={onClientPages}>
        Clients
      </NavItem>
      <NavItem to="/dashboard" active={pathname === "/dashboard"}>
        Dashboard
      </NavItem>

      <div className="ml-auto flex items-center gap-3 md:mt-auto md:ml-0 md:flex-col md:items-stretch md:gap-3 md:border-t md:border-line md:pt-4">
        <div className="hidden px-2 text-xs md:block">
          <div className="font-semibold text-ink">{user.agencyName}</div>
          <div className="truncate text-ink-muted">{user.email}</div>
        </div>
        <button
          onClick={onLogout}
          className="rounded-lg px-2 py-1.5 text-left text-sm font-medium whitespace-nowrap text-ink-soft hover:bg-white hover:text-ink"
        >
          Log out
        </button>
      </div>
    </aside>
  );
}

function NavItem({ to, active, children }: { to: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
        active ? "bg-white text-ink shadow-xs" : "text-ink-soft hover:bg-white/70 hover:text-ink"
      }`}
    >
      {children}
    </Link>
  );
}

function NotFoundPage() {
  return (
    <div className="py-16 text-center">
      <p className="font-serif text-2xl font-semibold">This page does not exist.</p>
      <Link to="/" className="mt-3 inline-block text-sm font-medium text-accent hover:underline">
        Back to clients
      </Link>
    </div>
  );
}
