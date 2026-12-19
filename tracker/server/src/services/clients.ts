// Business rules and database access for clients.
// Every query includes `agency_id = $n`, so an agency can only ever see or
// change its own clients. Another agency's client looks exactly like one
// that does not exist (404).

import { pool } from "../db";
import { HttpError } from "../errors";

export type ClientStatus = "active" | "paused";

export interface Client {
  id: number;
  name: string;
  status: ClientStatus;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

// Column list with camelCase names, shared by every query below.
const CLIENT_COLUMNS = `
  id, name, status,
  archived_at AS "archivedAt",
  created_at AS "createdAt",
  updated_at AS "updatedAt"`;

/** Where the previous page ended: the last client's name and id. */
export interface ClientCursor {
  name: string;
  id: number;
}

export interface ClientPage {
  items: Client[];
  nextCursor: ClientCursor | null; // null = this is the last page
}

export interface ListClientsOptions {
  search?: string;
  cursor?: ClientCursor;
  limit: number;
}

/**
 * Builds the SQL for one page of non-archived clients, ordered A–Z by (name, id).
 *
 * Keyset pagination: instead of OFFSET (which reads and throws away every
 * earlier row), we ask for rows that come after the last row of the previous
 * page: (name, id) > (cursor.name, cursor.id). The id breaks ties between
 * clients with the same name, so every client has exactly one position.
 *
 * We fetch limit + 1 rows: if the extra row exists, there is another page.
 * Exported so the benchmark script can EXPLAIN exactly the same query.
 */
export function buildListClientsQuery(agencyId: number, options: ListClientsOptions) {
  const params: unknown[] = [agencyId];
  const conditions = ["agency_id = $1", "archived_at IS NULL"];

  if (options.search) {
    params.push(escapeLikePattern(options.search));
    conditions.push(`name ILIKE '%' || $${params.length} || '%'`);
  }
  if (options.cursor) {
    params.push(options.cursor.name, options.cursor.id);
    conditions.push(`(name, id) > ($${params.length - 1}, $${params.length})`);
  }
  params.push(options.limit + 1);

  const text = `
    SELECT ${CLIENT_COLUMNS}
      FROM clients
     WHERE ${conditions.join(" AND ")}
     ORDER BY name, id
     LIMIT $${params.length}`;

  return { text, params };
}

/** One page of non-archived clients, A–Z, optionally filtered by name (case-insensitive, matches anywhere). */
export async function listClients(agencyId: number, options: ListClientsOptions): Promise<ClientPage> {
  const { text, params } = buildListClientsQuery(agencyId, options);
  const result = await pool.query<Client>(text, params);

  const hasMore = result.rows.length > options.limit;
  const items = hasMore ? result.rows.slice(0, options.limit) : result.rows;
  const lastItem = items[items.length - 1];

  return {
    items,
    nextCursor: hasMore ? { name: lastItem.name, id: lastItem.id } : null,
  };
}

export async function createClient(agencyId: number, input: { name: string; status: ClientStatus }): Promise<Client> {
  const result = await pool.query<Client>(
    `INSERT INTO clients (agency_id, name, status)
     VALUES ($1, $2, $3)
     RETURNING ${CLIENT_COLUMNS}`,
    [agencyId, input.name, input.status],
  );
  return result.rows[0];
}

/** Returns the client (archived ones included) or throws 404. */
export async function getClient(agencyId: number, clientId: number): Promise<Client> {
  const result = await pool.query<Client>(
    `SELECT ${CLIENT_COLUMNS} FROM clients WHERE id = $1 AND agency_id = $2`,
    [clientId, agencyId],
  );
  if (result.rows.length === 0) {
    throw new HttpError(404, "Client not found");
  }
  return result.rows[0];
}

/** Throws 409 if the client is archived. Archived clients and their tasks are read-only. */
export function assertNotArchived(client: Client): void {
  if (client.archivedAt !== null) {
    throw new HttpError(409, "Client is archived and cannot be changed");
  }
}

export async function updateClient(
  agencyId: number,
  clientId: number,
  changes: { name?: string; status?: ClientStatus },
): Promise<Client> {
  // "AND archived_at IS NULL" makes the check and the change one step. If an
  // archive commits at the same moment, PostgreSQL re-checks this condition on
  // the newest row, so the edit cannot slip in after the archive.
  // COALESCE keeps the current value for any field that was not sent.
  const result = await pool.query<Client>(
    `UPDATE clients
        SET name = COALESCE($3, name),
            status = COALESCE($4, status),
            updated_at = now()
      WHERE id = $1 AND agency_id = $2 AND archived_at IS NULL
      RETURNING ${CLIENT_COLUMNS}`,
    [clientId, agencyId, changes.name ?? null, changes.status ?? null],
  );
  if (result.rows.length === 0) {
    // Nothing updated: either no such client (404) or it is archived (409).
    assertNotArchived(await getClient(agencyId, clientId));
  }
  return result.rows[0];
}

/** Hides the client from listings. Archiving an already archived client changes nothing. */
export async function archiveClient(agencyId: number, clientId: number): Promise<Client> {
  // Only archives a client that is not archived yet, so two archives sent at
  // the same moment keep the first archive time.
  const result = await pool.query<Client>(
    `UPDATE clients
        SET archived_at = now(), updated_at = now()
      WHERE id = $1 AND agency_id = $2 AND archived_at IS NULL
      RETURNING ${CLIENT_COLUMNS}`,
    [clientId, agencyId],
  );
  // Nothing updated: already archived (return it unchanged) or no such client (404).
  return result.rows[0] ?? getClient(agencyId, clientId);
}

/**
 * In ILIKE, `%` and `_` are wildcards and `\` escapes them. Escape them in the
 * user's search text so searching for "50%" finds "50%", not everything.
 */
function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}
