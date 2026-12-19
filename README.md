# 8 Views — Software Engineering Internship Challenge

My submission includes two TypeScript algorithm problems and a full-stack client and task tracker. The algorithm solutions can be tested independently without a database.

## Problems completed

| Problem | Implementation | Progress |
|---|---|---|
| 1. Suspicious logins | Sliding window, grouping by user and live detection | Levels 1–3 implemented; [Level 4 design](algorithms/src/problem1/level4-design.md) |
| 2. First free meeting slot | Interval merging and maximum attendance | Levels 1–3 implemented; [Level 4 design](algorithms/src/problem2/level4-design.md) |
| 4. Client and task tracker | Full-stack agency management application | Levels 1–4 implemented |

See [APPROACH.md](APPROACH.md) for my reasoning, trade-offs, complexity analysis, testing and AI usage.

## Client and task tracker

A small application that helps an agency manage clients, track tasks and identify overdue work.

- **Clients:** Create, edit, search, paginate and archive clients.
- **Tasks:** Create tasks with due dates, update their status and add dependencies.
- **Dashboard:** View overdue tasks and outstanding work across clients.
- **Authentication:** Separate agency accounts with access restricted to their own data.
- **Reliability:** Server-side validation, circular dependency checks, database transactions, and loading, empty and error states.

**Stack:** React, Vite, Tailwind CSS, Express, TypeScript, PostgreSQL and Zod. Tests use Vitest and Supertest.

## Quick start

Expected setup time: approximately 5–10 minutes with Node.js and Docker already installed.

### Prerequisites

- Node.js 22.22 or later in the 22.x series, 24.x or 26.x, with npm.
- Docker Desktop running, or Docker Engine with Docker Compose.

Check your installation:

```bash
node -v
npm -v
docker compose version
```

### 1. Configure the environment and start PostgreSQL

From the repository root:

```bash
cp .env.example .env
docker compose up -d --wait
```

On Windows Command Prompt, use `copy .env.example .env` instead of `cp`.

Docker starts PostgreSQL 17 on port 5432 and creates two databases: `tracker` for the application and `tracker_test` for automated tests. The example environment file contains working local settings.

### 2. Start the backend

In the first terminal, from the repository root:

> **Note:** `npm run db:setup` resets the application database and loads demo data. Do not run it again unless you want to delete existing tracker data.

```bash
cd tracker/server
npm ci
npm run db:setup
npm run dev
```

API: http://localhost:4000

Health check: http://localhost:4000/api/health

### 3. Start the frontend

In a second terminal, from the repository root:

```bash
cd tracker/client
npm ci
npm run dev
```

Open http://localhost:5173.

### 4. Log in with a demo account

| Agency | Email | Password |
|---|---|---|
| Brightline Studio | `alice@brightline.test` | `password123` |
| Harbor PR | `bob@harborpr.test` | `password123` |

Brightline Studio has 30 clients and Harbor PR has 3 clients. These accounts and passwords are for local demonstration only.

To explore the application:

1. Log in as Alice, search and edit a client, and browse the paginated list.
2. Open a client, create a task and try changing a task whose prerequisite is unfinished.
3. Open the dashboard to see overdue work. Demo due dates are relative to the day the database is initialized.
4. Log out and sign in as Bob to see a separate agency's data.

## Running tests

The project contains 246 automated tests across the three problems.

| Component | Tests |
|---|---|
| Problem 1 | 39 |
| Problem 2 | 38 |
| Tracker backend | 169 |
| **Total** | **246** |

### Problems 1 and 2

No database or server is required. From the repository root:

```bash
cd algorithms
npm ci
npm test
npm run typecheck
```

To run one problem at a time, use `npm test -- problem1` or `npm test -- problem2`.

### Tracker backend

Make sure the PostgreSQL container is running and the root `.env` exists. From the repository root:

```bash
cd tracker/server
npm ci
npm test
npm run typecheck
```

The tests use the separate `tracker_test` database, not the application's database. They cover validation, authentication, agency isolation, pagination, task dependencies, concurrent updates and dashboard calculations.

### Tracker frontend

From the repository root:

```bash
cd tracker/client
npm ci
npm run typecheck
npm run build
```

These commands check TypeScript and create the production build.

## Performance benchmark

The tracker supports server-side keyset pagination, ordered by client name and ID. The optional seed creates 50,000 additional clients and 150,000 tasks.

Stop the API server before benchmarking. The benchmark temporarily drops indexes inside a transaction to compare query performance, which locks the relevant tables.

From the repository root:

```bash
cd tracker/server
npm run db:seed
npm run db:benchmark
```

Example results from the repository's earlier benchmark run:

| Query at client position 40,000 | With indexes |
|---|---|
| Keyset pagination | 0.66 ms |
| OFFSET pagination | 11.1 ms |

Timings depend on the machine and database contents. The benchmark prints current measurements and query plans with and without indexes.

To restore the small demo dataset, run `npm run db:setup` in `tracker/server`. This deletes existing application data.

## Project structure

```text
algorithms/
  src/
    problem1/          # Suspicious login solutions and tests
    problem2/          # Meeting slot solutions and tests

tracker/
  server/
    db/schema.sql      # Tables, constraints and indexes
    src/
      routes/          # API request handling
      services/        # Business rules and database queries
      auth.ts          # Authentication and CSRF protection
    test/              # Backend integration tests
  client/
    src/
      pages/           # Login, clients, tasks and dashboard
      api.ts           # API requests and error handling

docker-compose.yml     # PostgreSQL setup
.env.example           # Example local configuration
APPROACH.md            # Decisions, assumptions and trade-offs
```

**Architecture:** React → Express routes → services → PostgreSQL.

Routes handle HTTP requests and validation. Services contain the main business rules, including blocking unfinished prerequisites and rejecting circular dependencies. PostgreSQL constraints and transactions help enforce data integrity.

**Agency isolation:** The server takes the agency ID from the verified login token, not from an ID supplied by the browser. Queries are scoped to that agency and return 404 for another agency's records. Integration tests check that one agency cannot read or modify another agency's data.

## API reference

Except for login, logout and health, routes require the login cookie. Requests that modify data require the `X-Requested-With` header; the frontend sends it automatically.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | Log out |
| GET | `/api/auth/me` | Current user and application time zone |
| GET | `/api/clients?search=&limit=&cursor=` | Search and paginate clients |
| POST | `/api/clients` | Create a client |
| GET, PATCH | `/api/clients/:id` | View or edit a client |
| POST | `/api/clients/:id/archive` | Archive a client |
| GET, POST | `/api/clients/:id/tasks` | List or create tasks |
| PATCH | `/api/tasks/:id` | Update task status |
| POST | `/api/tasks/:id/dependencies` | Add a prerequisite |
| DELETE | `/api/tasks/:id/dependencies/:dependsOnTaskId` | Remove a prerequisite |
| GET | `/api/dashboard` | Counts and overdue tasks |
| GET | `/api/health` | API and database health |

## Environment variables

Copy `.env.example` to `.env` in the repository root. The example is configured for local development.

| Variable | Purpose / local value |
|---|---|
| `DATABASE_URL` | `postgres://tracker:tracker@localhost:5432/tracker` |
| `TEST_DATABASE_URL` | `postgres://tracker:tracker@localhost:5432/tracker_test`; database name must end in `_test` |
| `PORT` | `4000`; also update the proxy in `tracker/client/vite.config.ts` if changed |
| `JWT_SECRET` | At least 32 characters; use a long random secret outside local development |
| `APP_ORIGIN` | `http://localhost:5173`; no path or trailing slash |
| `APP_TIMEZONE` | `UTC` by default; controls the date used for overdue tasks |

## Troubleshooting

| Issue | Solution |
|---|---|
| Port 5432 already in use | Stop the other PostgreSQL instance, or change the host port in Docker Compose and both database URLs in `.env`. |
| Port 5173 or 4000 already in use | Free the port, or update the frontend address/origin or backend port/proxy together. |
| Test database does not exist | Run `docker compose down -v` followed by `docker compose up -d --wait`, then run `npm run db:setup` in `tracker/server`. This deletes local database data. |
| Frontend cannot reach the server | Ensure the API is running and the health endpoint is reachable. |
| npm warns about esbuild install scripts | No additional approval is needed for the supplied local setup. |
| Need to restore demo data | Run `npm run db:setup` in `tracker/server`. This deletes existing tracker data. |

To stop the application, press Ctrl+C in both development terminals. Run `docker compose down` from the repository root to stop PostgreSQL without deleting its stored data.
