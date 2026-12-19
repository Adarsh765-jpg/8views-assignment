// Client list: search, create, edit in place, archive.

import { type FormEvent, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router";
import { archiveClient, createClient, errorMessage, listClients, updateClient } from "../api";
import { ClientAvatar } from "../components/ClientAvatar";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Bone, EmptyView, ErrorView, InlineError, SkeletonView } from "../components/StatusViews";
import { useToast } from "../components/Toast";
import type { Client, ClientStatus } from "../types";
import { collapse } from "../motion";
import {
  cardClass,
  inputClass,
  linkClass,
  pageClass,
  pageTitleClass,
  primaryButtonClass,
  secondaryButtonClass,
  staggerStyle,
} from "../ui";
import { usePageTitle } from "../usePageTitle";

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
  const searchRef = useRef<HTMLInputElement>(null);
  usePageTitle("Clients");

  // After a status change or archive, change just that row. Reloading would drop
  // every page loaded with "Load more" and lose the user's place in a long list.
  // A RENAME is different: the client may now belong on another page (A to Z),
  // or no longer match the search, and "Load more" would show it a second time.
  // So reload from the first page and let the server put it in the right place.
  function handleUpdated(updated: Client, renamed: boolean) {
    if (renamed) {
      refocusAfterRename.current = true;
      reload();
      return;
    }
    setClients((current) => current?.map((client) => (client.id === updated.id ? updated : client)) ?? null);
  }

  // If the renamed row is no longer shown, its focused Edit button went with it:
  // put keyboard focus on the search box instead of leaving it nowhere.
  const refocusAfterRename = useRef(false);
  useEffect(() => {
    if (!refocusAfterRename.current || loading) return;
    refocusAfterRename.current = false;
    if (document.activeElement === document.body) searchRef.current?.focus();
  }, [clients, loading]);
  function removeClient(id: number) {
    // Filter the list as it is NOW (not as it was when Archive was clicked): another
    // archive, "Load more" or a new search may have changed it in the meantime.
    setClients((current) => current?.filter((client) => client.id !== id) ?? null);
    searchRef.current?.focus(); // the archived row (and its focused button) is gone
  }

  // Archived every shown row, but more pages exist: fetch the next ones.
  useEffect(() => {
    if (clients?.length === 0 && nextCursor !== null) reload();
  }, [clients, nextCursor]);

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
    <main className={pageClass}>
      <h1 className={pageTitleClass}>Clients</h1>
      <p className="mt-1 mb-6 text-sm text-ink-muted">Everyone your agency works for, A to Z.</p>

      <NewClientForm onCreated={reload} />

      <div className="mt-8 mb-3 flex items-center gap-3">
        <div className="relative w-full max-w-sm">
          <SearchIcon />
          <input
            ref={searchRef}
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search clients by name"
            aria-label="Search clients by name"
            className={`${inputClass} w-full pl-9`}
          />
        </div>
        {loading && clients !== null && <span className="text-sm text-ink-muted">Searching…</span>}
      </div>

      {error ? (
        <ErrorView message={error} onRetry={reload} />
      ) : clients === null ? (
        <ClientListSkeleton />
      ) : clients.length === 0 ? (
        <EmptyView message={search ? `No clients match "${search}".` : "No clients yet. Add your first client above."} />
      ) : (
        <>
          <ul className={`${cardClass} divide-y divide-line overflow-hidden`}>
            {clients.map((client, index) => (
              <ClientRow
                key={client.id}
                // The server sends 10 clients per page: each new page fades in from its own first row.
                index={index % 10}
                client={client}
                onUpdated={handleUpdated}
                onArchived={removeClient}
              />
            ))}
          </ul>
          {nextCursor !== null && (
            <div className="mt-4 text-center">
              <button onClick={loadMore} disabled={loadingMore || loading} className={secondaryButtonClass}>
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
  const showToast = useToast();
  const [name, setName] = useState("");
  const [status, setStatus] = useState<ClientStatus>("active");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await createClient({ name, status });
      showToast(`Added "${created.name}"`);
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
    <form onSubmit={handleSubmit} className={`${cardClass} p-4`}>
      <div className="flex flex-wrap gap-3">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="New client name"
          aria-label="New client name"
          className={`${inputClass} min-w-48 flex-1`}
        />
        <StatusSelect value={status} onChange={setStatus} label="New client status" />
        <button type="submit" disabled={saving} className={primaryButtonClass}>
          {saving ? "Adding…" : "Add client"}
        </button>
      </div>
      <InlineError message={error} />
    </form>
  );
}

function ClientRow({
  index,
  client,
  onUpdated,
  onArchived,
}: {
  index: number;
  client: Client;
  onUpdated: (client: Client, renamed: boolean) => void;
  onArchived: (id: number) => void;
}) {
  const showToast = useToast();
  const [editing, setEditing] = useState(false);
  const [confirmingArchive, setConfirmingArchive] = useState(false);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const archiveButtonRef = useRef<HTMLButtonElement>(null);
  const rowRef = useRef<HTMLLIElement>(null);
  // The fade-in plays once, when the row first appears. Without this, leaving
  // edit mode would add the class again and replay it (the row blinks out).
  const [hasEntered, setHasEntered] = useState(false);
  const wasEditing = useRef(false);

  // After Save or Cancel, put keyboard focus back on this row's Edit button.
  useEffect(() => {
    if (wasEditing.current && !editing) editButtonRef.current?.focus();
    wasEditing.current = editing;
  }, [editing]);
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
      const updated = await updateClient(client.id, { name, status });
      setSaving(false); // in the same render as leaving edit mode, so the Edit button is enabled when it gets focus
      setEditing(false);
      onUpdated(updated, updated.name !== client.name);
      showToast("Changes saved");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    setConfirmingArchive(false);
    setSaving(true);
    setError(null);
    try {
      await archiveClient(client.id);
      showToast(`Archived "${client.name}"`);
      await collapse(rowRef.current).catch(() => {}); // fold the row away, then remove it
      onArchived(client.id);
    } catch (err) {
      // Enable the button right now (flushSync), so focus can go back to it.
      flushSync(() => {
        setError(errorMessage(err));
        setSaving(false);
      });
      archiveButtonRef.current?.focus();
    }
  }

  if (editing) {
    return (
      <li className="bg-paper px-4 py-3">
        <form onSubmit={handleSave} className="flex flex-wrap gap-3">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label="Client name"
            autoFocus
            className={`${inputClass} min-w-48 flex-1`}
          />
          <StatusSelect value={status} onChange={setStatus} label="Client status" />
          <button type="submit" disabled={saving} className={primaryButtonClass}>
            {saving ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={() => setEditing(false)} disabled={saving} className={secondaryButtonClass}>
            Cancel
          </button>
        </form>
        <InlineError message={error} />
      </li>
    );
  }

  return (
    <li
      ref={rowRef}
      style={staggerStyle(index)}
      onAnimationEnd={(event) => event.target === event.currentTarget && setHasEntered(true)}
      className={`${hasEntered ? "" : "stagger-in"} px-4 py-3 transition-[background-color] hover:bg-paper`}
    >
      {/* On narrow screens the badge and buttons wrap onto a second line instead of squeezing the name. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-48 items-center gap-3">
          <ClientAvatar id={client.id} name={client.name} />
          <Link to={`/clients/${client.id}`} className={`${linkClass} truncate text-sm`}>
            {client.name}
          </Link>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <ClientStatusBadge status={client.status} />
          <button ref={editButtonRef} onClick={startEditing} disabled={saving} className={secondaryButtonClass}>
            Edit
          </button>
          <button
            ref={archiveButtonRef}
            onClick={() => setConfirmingArchive(true)}
            disabled={saving}
            className={secondaryButtonClass}
          >
            Archive
          </button>
        </div>
      </div>
      <InlineError message={error} />
      <ConfirmDialog
        open={confirmingArchive}
        title={`Archive "${client.name}"?`}
        message="It will be hidden from this list and its tasks become read-only. Its history is kept."
        confirmLabel="Archive client"
        onConfirm={handleArchive}
        onCancel={() => setConfirmingArchive(false)}
      />
    </li>
  );
}

/** Grey rows shaped like the client list, shown while the first page loads. */
function ClientListSkeleton() {
  return (
    <SkeletonView label="Loading clients…">
      <div className={`${cardClass} divide-y divide-line`}>
        {["w-40", "w-28", "w-48", "w-32", "w-44"].map((nameWidth) => (
          <div key={nameWidth} className="flex items-center gap-3 px-4 py-3.5">
            <Bone className="h-8 w-8 rounded-lg" />
            <Bone className={`h-3.5 ${nameWidth}`} />
            <Bone className="ml-auto h-5 w-14 rounded-full" />
            <Bone className="h-8 w-12" />
            <Bone className="h-8 w-16" />
          </div>
        ))}
      </div>
    </SkeletonView>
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
  const colors =
    status === "active" ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15" : "bg-amber-50 text-amber-800 ring-amber-600/20";
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${colors}`}>
      {status === "active" ? "Active" : "Paused"}
    </span>
  );
}

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
    >
      <circle cx="9" cy="9" r="6" />
      <path d="m13.5 13.5 4 4" strokeLinecap="round" />
    </svg>
  );
}
