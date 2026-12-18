import { type FormEvent, useState } from "react";
import { errorMessage, login } from "../api";
import { InlineError } from "../components/StatusViews";
import type { User } from "../types";

const inputClass = "w-full rounded-md border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none";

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
    <main className="mx-auto mt-12 max-w-sm">
      <h1 className="mb-4 text-2xl font-semibold">Log in</h1>
      <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-slate-200 bg-white p-6">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Email</span>
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Password</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={inputClass}
          />
        </label>
        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-50"
        >
          {saving ? "Logging in…" : "Log in"}
        </button>
        <InlineError message={error} />
      </form>
      <p className="mt-4 text-center text-sm text-slate-500">
        Demo: alice@agency-a.test or bob@agency-b.test, password <code>password123</code>
      </p>
    </main>
  );
}
