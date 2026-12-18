import { useEffect, useState } from "react";
import { Link, Route, Routes } from "react-router";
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
      <Shell>
        <ErrorView message={startupError} onRetry={() => window.location.reload()} />
      </Shell>
    );
  }
  if (user === undefined) {
    return (
      <Shell>
        <LoadingView label="Loading…" />
      </Shell>
    );
  }
  if (user === null) {
    return (
      <Shell>
        <LoginPage onLoggedIn={setUser} />
      </Shell>
    );
  }

  return (
    <Shell user={user} onLogout={handleLogout}>
      <Routes>
        <Route path="/" element={<ClientsPage />} />
        <Route path="/clients/:id" element={<ClientPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Shell>
  );
}

function Shell({ user, onLogout, children }: { user?: User; onLogout?: () => void; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <header className="mb-6 flex items-center gap-4 border-b border-slate-200 pb-4">
        <Link to="/" className="text-xl font-semibold text-slate-900">
          Client &amp; Task Tracker
        </Link>
        {user && (
          <>
            <nav className="flex gap-4 text-sm">
              <Link to="/" className="text-blue-700 hover:underline">
                Clients
              </Link>
              <Link to="/dashboard" className="text-blue-700 hover:underline">
                Dashboard
              </Link>
            </nav>
            <span className="ml-auto text-sm text-slate-600">
              {user.agencyName} · {user.email}
            </span>
            <button onClick={onLogout} className="rounded-md border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100">
              Log out
            </button>
          </>
        )}
      </header>
      {children}
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="py-8 text-center">
      <p className="text-slate-600">This page does not exist.</p>
      <Link to="/" className="mt-2 inline-block text-blue-700 hover:underline">
        Back to clients
      </Link>
    </div>
  );
}
