-- Problem 4 database schema.
-- Running this file DROPS and recreates every table: all data is deleted.
-- Use `npm run db:setup` (development) - tests apply it to tracker_test automatically.
--
-- The CHECK constraints and foreign keys guard basic data shape even if the
-- application code has a bug. The task dependency rules (same client, no
-- cycles, no unfinished prerequisite of a started task) are enforced in
-- src/services/tasks.ts, inside a transaction that locks the client row.

DROP TABLE IF EXISTS task_dependencies, tasks, clients, users, agencies CASCADE;

CREATE TABLE agencies (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       text NOT NULL CHECK (btrim(name) <> ''),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  agency_id     integer NOT NULL REFERENCES agencies (id),
  email         text NOT NULL UNIQUE CHECK (email = lower(email)), -- stored lowercase
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE clients (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  agency_id   integer NOT NULL REFERENCES agencies (id),
  name        text NOT NULL CHECK (btrim(name) <> '' AND length(name) <= 200),
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  archived_at timestamptz, -- NULL = not archived. Archived clients are hidden, never deleted.
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tasks (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  client_id  integer NOT NULL REFERENCES clients (id),
  title      text NOT NULL CHECK (btrim(title) <> '' AND length(title) <= 200),
  due_date   date NOT NULL, -- a calendar date, no time or time zone
  status     text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- The client list query is: one agency, not archived, ordered by (name, id),
-- starting after a cursor. This index holds exactly those rows in exactly that
-- order, so any page - first or 2,000th - is a short index range read.
-- It is partial (WHERE archived_at IS NULL) so archived clients take no space in it.
CREATE INDEX clients_list_idx ON clients (agency_id, name, id) WHERE archived_at IS NULL;

-- PostgreSQL does not index foreign keys automatically. Without this, showing
-- one client's tasks would scan every task in the table. Including due_date
-- and id also returns them already in the order the page shows them.
CREATE INDEX tasks_client_due_idx ON tasks (client_id, due_date, id);

-- "task_id depends on depends_on_task_id": the second must be done before the first can start.
CREATE TABLE task_dependencies (
  task_id            integer NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  depends_on_task_id integer NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, depends_on_task_id), -- no duplicate pairs
  CHECK (task_id <> depends_on_task_id)      -- a task cannot depend on itself
);

-- The primary key starts with task_id, so it cannot find "which tasks wait for
-- task X?" quickly. That question is asked before reopening a done task, and by
-- ON DELETE CASCADE. This index answers it without scanning the whole table.
CREATE INDEX task_dependencies_prerequisite_idx ON task_dependencies (depends_on_task_id);
