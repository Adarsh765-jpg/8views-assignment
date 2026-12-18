// Client list: search, create, edit in place, archive.

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { archiveClient, createClient, errorMessage, listClients, updateClient } from "../api";
import { EmptyView, ErrorView, InlineError, LoadingView } from "../components/StatusViews";
import type { Client, ClientStatus } from "../types";

const inputClass = "rounded-md border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none";
const buttonClass = "rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-50";
const smallButtonClass = "rounded-md border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100 disabled:opacity-50";

export function ClientsPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [clients, setClients] = useState<Client[] | null>(null); // null = not loaded yet
  const [nextCursor, setNextCursor] = useState<string | null>(null); // null = no more pages
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  // Every request gets a number. Only the newest request may update the page,
  // so an old, slow response (an earlier search, or "Load more" for a search
  // that has since changed) can never overwrite newer results.
  const latestRequest = useRef(0);

  const reload = () => setReloadCount((count) => count + 1);

  // Wait until the user stops typing for 300 ms before searching.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Load the FIRST page whenever the search changes or a reload is requested.
  useEffect(() => {
    const requestNumber = ++latestRequest.current;
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    setLoadMoreError(null);

    listClients(search)
      .then((page) => {
        if (requestNumber !== latestRequest.current) return;
        setClients(page.items);
        setNextCursor(page.nextCursor);
      })
      .catch((err) => {
        if (requestNumber === latestRequest.current) setError(errorMessage(err));
      })
      .finally(() => {
        if (requestNumber === latestRequest.current) setLoading(false);
      });
  }, [search, reloadCount]);

  // Add the next page to the end of the list.
  async function loadMore() {
    if (nextCursor === null) return;
    const requestNumber = ++latestRequest.current;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await listClients(search, nextCursor);
      if (requestNumber !== latestRequest.current) return;
      setClients((current) => [...(current ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      if (requestNumber === latestRequest.current) setLoadMoreError(errorMessage(err));
    } finally {
      if (requestNumber === latestRequest.current) setLoadingMore(false);
    }
  }

  return (
    <main>
      <h1 className="mb-4 text-2xl font-semibold">Clients</h1>

      <NewClientForm onCreated={reload} />

      <div className="my-4 flex items-center gap-3">
        <input
          type="search"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder="Search clients by name"
          aria-label="Search clients by name"
          className={`${inputClass} w-full max-w-sm`}
        />
        {loading && clients !== null && <span className="text-sm text-slate-500">Searching…</span>}
      </div>

      {error ? (
        <ErrorView message={error} onRetry={reload} />
      ) : clients === null ? (
        <LoadingView label="Loading clients…" />
      ) : clients.length === 0 ? (
        <EmptyView message={search ? `No clients match "${search}".` : "No clients yet. Add your first client above."} />
      ) : (
        <>
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {clients.map((client) => (
              <ClientRow key={client.id} client={client} onChanged={reload} />
            ))}
          </ul>
          {nextCursor !== null && (
            <div className="mt-4 text-center">
              <button onClick={loadMore} disabled={loadingMore || loading} className={smallButtonClass}>
                {loadingMore ? "Loading…" : "Load more"}
              </button>
              <InlineError message={loadMoreError} />
            </div>
          )}
        </>
      )}
    </main>
  );
}

function NewClientForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [status, setStatus] = useState<ClientStatus>("active");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await createClient({ name, status });
      setName("");
      setStatus("active");
      onCreated();
    } catch (err) {
      setError(errorMessage(err)); // keep what the user typed so they can fix it
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap gap-3">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="New client name"
          aria-label="New client name"
          className={`${inputClass} flex-1`}
        />
        <StatusSelect value={status} onChange={setStatus} label="New client status" />
        <button type="submit" disabled={saving} className={buttonClass}>
          {saving ? "Adding…" : "Add client"}
        </button>
      </div>
      <InlineError message={error} />
    </form>
  );
}

function ClientRow({ client, onChanged }: { client: Client; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(client.name);
  const [status, setStatus] = useState<ClientStatus>(client.status);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEditing() {
    setName(client.name);
    setStatus(client.status);
    setError(null);
    setEditing(true);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await updateClient(client.id, { name, status });
      setEditing(false);
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    if (!window.confirm(`Archive "${client.name}"? It will be hidden from this list.`)) return;
    setSaving(true);
    setError(null);
    try {
      await archiveClient(client.id);
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <li className="p-4">
        <form onSubmit={handleSave} className="flex flex-wrap gap-3">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label="Client name"
            className={`${inputClass} flex-1`}
          />
          <StatusSelect value={status} onChange={setStatus} label="Client status" />
          <button type="submit" disabled={saving} className={buttonClass}>
            {saving ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={() => setEditing(false)} disabled={saving} className={smallButtonClass}>
            Cancel
          </button>
        </form>
        <InlineError message={error} />
      </li>
    );
  }

  return (
    <li className="p-4">
      <div className="flex items-center gap-3">
        <Link to={`/clients/${client.id}`} className="flex-1 font-medium text-blue-700 hover:underline">
          {client.name}
        </Link>
        <ClientStatusBadge status={client.status} />
        <button onClick={startEditing} disabled={saving} className={smallButtonClass}>
          Edit
        </button>
        <button onClick={handleArchive} disabled={saving} className={smallButtonClass}>
          Archive
        </button>
      </div>
      <InlineError message={error} />
    </li>
  );
}

function StatusSelect({
  value,
  onChange,
  label,
}: {
  value: ClientStatus;
  onChange: (status: ClientStatus) => void;
  label: string;
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value as ClientStatus)}
      aria-label={label}
      className={inputClass}
    >
      <option value="active">Active</option>
      <option value="paused">Paused</option>
    </select>
  );
}

export function ClientStatusBadge({ status }: { status: ClientStatus }) {
  const colors = status === "active" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800";
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${colors}`}>
      {status === "active" ? "Active" : "Paused"}
    </span>
  );
}
