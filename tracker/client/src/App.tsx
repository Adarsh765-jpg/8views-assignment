import { useEffect, useState } from "react";
import { Link, Route, Routes, useLocation, useNavigate } from "react-router";
import { errorMessage, getCurrentUser, logout, SESSION_EXPIRED_EVENT } from "./api";
import { ErrorView, LoadingView } from "./components/StatusViews";
import { ToastProvider } from "./components/Toast";
import { ClientPage } from "./pages/ClientPage";
import { ClientsPage } from "./pages/ClientsPage";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";
import type { User } from "./types";
import { focusRing } from "./ui";
import { usePageTitle } from "./usePageTitle";

export function App() {
  // undefined = still checking, null = not logged in
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const navigate = useNavigate();

  // On first load, ask the server whether the login cookie is still valid.
  useEffect(() => {
    getCurrentUser()
      .then(setUser)
      .catch((err) => setStartupError(errorMessage(err)));
  }, []);

  // Any request that gets a 401 (for example after the 8-hour login expires)
  // sends the user back to the login page.
  useEffect(() => {
    const handleExpired = () => {
      setUser(null);
      setSessionExpired(true); // the login page explains why it appeared
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired);
  }, []);

  // Only leave the app once the server has really cleared the login cookie.
  // Otherwise a reload would log the user straight back in (bad on a shared computer).
  async function handleLogout() {
    setLogoutError(null);
    try {
      await logout();
    } catch (err) {
      setLogoutError(errorMessage(err));
      return;
    }
    setUser(null);
    setSessionExpired(false);
    navigate("/"); // the next person to log in starts on the client list, not on this page
  }

  function handleLoggedIn(loggedIn: User) {
    setSessionExpired(false);
    setUser(loggedIn);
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
    return <LoginPage onLoggedIn={handleLoggedIn} sessionExpired={sessionExpired} />;
  }

  return (
    <ToastProvider>
      <div className="min-h-screen md:flex">
        <Sidebar user={user} onLogout={handleLogout} />
        <div className="mx-auto w-full max-w-5xl px-5 py-8 md:px-10 md:py-10">
          {logoutError && (
            <p role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              Could not log out: {logoutError} You are still logged in. Please try again.
            </p>
          )}
          <Routes>
            <Route path="/" element={<ClientsPage />} />
            <Route path="/clients/:id" element={<ClientPage timeZone={user.timeZone} />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </div>
      </div>
    </ToastProvider>
  );
}

/** Left sidebar on wide screens; a bar across the top on small screens. */
function Sidebar({ user, onLogout }: { user: User; onLogout: () => void }) {
  const { pathname } = useLocation();
  const onClientPages = pathname === "/" || pathname.startsWith("/clients/");

  return (
    <aside className="flex items-center gap-1 border-b border-line bg-sidebar px-3 py-3 sm:gap-2 sm:px-4 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:flex-col md:items-stretch md:gap-1 md:border-r md:border-b-0 md:px-3 md:py-5">
      <Link to="/" aria-label="Tracker home" className="mr-1 flex items-center gap-2 px-1 font-semibold text-ink sm:mr-2 sm:px-2 md:mr-0 md:mb-6">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-ink text-xs font-bold text-white">T</span>
        <span className="hidden sm:inline">Tracker</span>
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
          className={`rounded-lg px-2 py-1.5 text-left text-sm font-medium whitespace-nowrap text-ink-soft hover:bg-white hover:text-ink ${focusRing}`}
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
      className={`rounded-lg px-2.5 py-1.5 text-sm font-medium md:px-3 ${focusRing} ${
        active ? "bg-white text-ink shadow-xs" : "text-ink-soft hover:bg-white/70 hover:text-ink"
      }`}
    >
      {children}
    </Link>
  );
}

function NotFoundPage() {
  usePageTitle("Not found");
  return (
    <div className="py-16 text-center">
      <p className="font-serif text-2xl font-semibold">This page does not exist.</p>
      <Link to="/" className="mt-3 inline-block text-sm font-medium text-accent hover:underline">
        Back to clients
      </Link>
    </div>
  );
}
