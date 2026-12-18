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

/** Non-archived clients, A–Z, optionally filtered by a name search (case-insensitive, matches anywhere). */
export async function listClients(agencyId: number, search?: string): Promise<Client[]> {
  const result = await pool.query<Client>(
    `SELECT ${CLIENT_COLUMNS}
       FROM clients
      WHERE agency_id = $1
        AND archived_at IS NULL
        AND ($2::text IS NULL OR name ILIKE '%' || $2 || '%')
      ORDER BY name, id`,
    [agencyId, search ? escapeLikePattern(search) : null],
  );
  return result.rows;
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
  const client = await getClient(agencyId, clientId);
  assertNotArchived(client);

  // COALESCE keeps the current value for any field that was not sent.
  const result = await pool.query<Client>(
    `UPDATE clients
        SET name = COALESCE($3, name),
            status = COALESCE($4, status),
            updated_at = now()
      WHERE id = $1 AND agency_id = $2
      RETURNING ${CLIENT_COLUMNS}`,
    [clientId, agencyId, changes.name ?? null, changes.status ?? null],
  );
  return result.rows[0];
}

/** Hides the client from listings. Archiving an already archived client changes nothing. */
export async function archiveClient(agencyId: number, clientId: number): Promise<Client> {
  const client = await getClient(agencyId, clientId);
  if (client.archivedAt !== null) {
    return client;
  }

  const result = await pool.query<Client>(
    `UPDATE clients
        SET archived_at = now(), updated_at = now()
      WHERE id = $1 AND agency_id = $2
      RETURNING ${CLIENT_COLUMNS}`,
    [clientId, agencyId],
  );
  return result.rows[0];
}

/**
 * In ILIKE, `%` and `_` are wildcards and `\` escapes them. Escape them in the
 * user's search text so searching for "50%" finds "50%", not everything.
 */
function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}
