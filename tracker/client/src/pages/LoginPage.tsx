import { type FormEvent, useState } from "react";
import { errorMessage, login } from "../api";
import { InlineError } from "../components/StatusViews";
import type { User } from "../types";
import { inputClass, primaryButtonClass } from "../ui";

export function LoginPage({ onLoggedIn }: { onLoggedIn: (user: User) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { user } = await login(email, password);
      onLoggedIn(user);
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-center gap-2 font-semibold text-ink">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink text-sm font-bold text-white">T</span>
          Client &amp; Task Tracker
        </div>

        <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-white p-8 shadow-sm">
          <h1 className="font-serif text-2xl font-semibold tracking-tight">Log in</h1>
          <p className="mt-1 mb-6 text-sm text-ink-muted">Welcome back. Sign in to your agency.</p>

          <label className="mb-4 block">
            <span className="mb-1.5 block text-sm font-medium text-ink-soft">Email</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={`${inputClass} w-full`}
            />
          </label>
          <label className="mb-6 block">
            <span className="mb-1.5 block text-sm font-medium text-ink-soft">Password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`${inputClass} w-full`}
            />
          </label>
          <button type="submit" disabled={saving} className={`${primaryButtonClass} w-full py-2.5`}>
            {saving ? "Logging in…" : "Log in"}
          </button>
          <InlineError message={error} />
        </form>

        <div className="mt-4 rounded-xl border border-line bg-sidebar px-4 py-3 text-xs text-ink-soft">
          <p className="mb-1 font-semibold text-ink">Demo accounts (password: password123)</p>
          <p>alice@agency-a.test (Agency A)</p>
          <p>bob@agency-b.test (Agency B)</p>
        </div>
      </div>
    </main>
  );
}
