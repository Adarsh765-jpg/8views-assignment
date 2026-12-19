# Software Engineering Intern — Take-Home Challenge

This repository contains three of the four problems. Each one runs and is tested on its own.

| Problem | Folder | Levels done |
|---|---|---|
| 1. Suspicious logins | [`algorithms/src/problem1`](algorithms/src/problem1) | 1, 2, 3 in code; 4 as a written design |
| 2. First free meeting slot | [`algorithms/src/problem2`](algorithms/src/problem2) | 1, 2, 3 in code; 4 as a written design |
| 4. Client and task tracker | [`tracker/`](tracker) | 1, 2, 3 (login and task dependencies), 4 (overdue dashboard) |

How I approached each problem, the options I weighed, how I checked them and what they cost are in [APPROACH.md](APPROACH.md).

## Prerequisites

- **Node.js 22 (22.22 or later), 24 or 26** with npm. Check with `node -v`. (Odd versions such as 23 and 25 are not supported by the test runner.)
- **Docker Desktop**, for PostgreSQL 17. It must be running before the steps below.

All commands start in the repository root. They work in PowerShell, Command Prompt (use `copy` instead of `cp`), macOS and Linux terminals.

## Problem 4: run the tracker (about 5 minutes)

**1. Settings.** Copy the example settings. They already match the Docker database.
```bash
cp .env.example .env
```

**2. Database.** This starts PostgreSQL 17 on port 5432 and creates two databases: `tracker` for the app and `tracker_test` for the tests.
```bash
docker compose up -d --wait
```
`--wait` returns once the database is ready to accept connections, so the next step cannot start too early.

**3. Backend** (first terminal). This creates the tables and demo data, then starts the API on http://localhost:4000.

> **Warning:** `npm run db:setup` deletes everything in the `tracker` database and starts again with the demo data. Run it again only when you want a clean start.

```bash
cd tracker/server
npm ci
npm run db:setup
npm run dev
```

**4. Frontend** (second terminal).
```bash
cd tracker/client
npm ci
npm run dev
```

**5. Open http://localhost:5173 and log in.** Both demo users have the password `password123`.

| Email | Agency |
|---|---|
| `alice@brightline.test` | Brightline Studio, a web and brand studio (30 clients: three pages of 10 in the client list) |
| `bob@harborpr.test` | Harbor PR, a PR and content agency (3 clients) |

Log in as one, note the clients, then log out and log in as the other: neither agency can see the other's data. The demo due dates are relative to the day you run `npm run db:setup`, so there are always a few late tasks on the dashboard, some due soon and some blocked by others.

> **Note:** `npm ci` in `tracker/server` may print `npm warn install-scripts ... esbuild`. This is npm asking whether one package may run its install script. Nothing needs to be approved: the server runs without it.

### Optional: 50,000 clients and the benchmark
`db:seed` adds 50,000 clients and 150,000 tasks to Brightline Studio (about 2 seconds). `db:benchmark` prints timings and query plans, with and without the indexes. Stop the API server first: while the indexes are dropped the tables are locked, so the app would wait. `db:setup` goes back to the small demo data and deletes everything else.
```bash
cd tracker/server
npm run db:seed
npm run db:benchmark
npm run db:setup
```

### Tests
The server tests use the separate `tracker_test` database and never touch the app's data. The database must be running (step 2). There are 169 server tests: validation, odd input, pagination, login, agency isolation, dependencies, races and the dashboard. For the frontend, `npm run build` type checks and makes a production build.
```bash
cd tracker/server
npm test
npm run typecheck

cd ../client
npm run typecheck
npm run build
```

## Problems 1 and 2: run the tests

These are plain TypeScript functions with Vitest tests. They need no database or server.
There are 77 tests: Problem 1 (39) and Problem 2 (38). `npm test -- problem1` runs only Problem 1.
```bash
cd algorithms
npm ci
npm test
npm run typecheck
```

The Level 4 answers are written designs: [`problem1/level4-design.md`](algorithms/src/problem1/level4-design.md) and [`problem2/level4-design.md`](algorithms/src/problem2/level4-design.md).

## Environment variables

All of these live in `.env` at the repository root. The server reads them, and `.env.example` has working values for local use.

| Variable | Example | Meaning |
|---|---|---|
| `DATABASE_URL` | `postgres://tracker:tracker@localhost:5432/tracker` | The app's database |
| `TEST_DATABASE_URL` | `postgres://tracker:tracker@localhost:5432/tracker_test` | The test database. Tests refuse to run unless its name ends in `_test`. |
| `PORT` | `4000` | API port. The frontend's dev server forwards `/api` to port 4000, set in `tracker/client/vite.config.ts`: change both together. |
| `JWT_SECRET` | 32 or more characters | Signs login tokens. Use a long random value in production. |
| `APP_ORIGIN` | `http://localhost:5173` | The frontend's address, with no path or trailing slash (checked at startup). Requests that change data must come from it (CSRF check). |
| `APP_TIMEZONE` | `UTC` | The time zone that decides "today" for overdue tasks, e.g. `Asia/Kolkata`. |

## How the tracker is built

```
tracker/
  server/                Express 5 + PostgreSQL (pg) + Zod, TypeScript
    db/schema.sql        tables, constraints and indexes, the whole data model in one file
    src/routes/          HTTP only: read and validate the request, call a service, send the result
    src/services/        business rules and SQL: clients, tasks and dependencies, dashboard, login
    src/auth.ts          login cookie, requireAuth (sets the agency from the token), CSRF check
    test/                Vitest + Supertest against the real test database
  client/                React 19 + Vite + Tailwind CSS + React Router
    src/api.ts           every call to the backend, with error handling in one place
    src/pages/           Clients, Client (tasks and dependencies), Dashboard, Login
```

**Where the business rules live:** in `tracker/server/src/services/`. For example, "a task cannot start until its prerequisites are done" and "no circular dependencies" are in `services/tasks.ts` and `services/dependencyGraph.ts`. Routes stay thin. The database adds a second safety net through foreign keys and CHECK constraints.

**How agency A can never see agency B's data:** the agency id comes only from the signed login token, never from the URL or the request body. Every query filters by it, and another agency's client or task returns the same 404 as one that does not exist. `test/isolation.test.ts` tries every endpoint against the other agency's data.

### API

All routes except login, logout and health need the login cookie. Requests that change data need the `X-Requested-With` header (the frontend sends it).

| Method and path | What it does |
|---|---|
| `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Log in, log out, current user (also returns the server's `APP_TIMEZONE`, so the client page's "due today / late" matches the dashboard) |
| `GET /api/clients?search=&limit=&cursor=` | One page of clients in name order, plus `nextCursor` |
| `POST /api/clients`, `GET/PATCH /api/clients/:id`, `POST /api/clients/:id/archive` | Create, read, edit, archive a client |
| `GET/POST /api/clients/:id/tasks` | A client's tasks, add a task |
| `PATCH /api/tasks/:id` | Change a task's status (the dependency rules apply) |
| `POST /api/tasks/:id/dependencies`, `DELETE /api/tasks/:id/dependencies/:dependsOnTaskId` | Add or remove a prerequisite |
| `GET /api/dashboard` | Counts and overdue tasks grouped by client |
| `GET /api/health` | Whether the API and the database are up |

## Troubleshooting

- **`port is already allocated` on 5432**: another PostgreSQL is running. Stop it, or change the left side of `"5432:5432"` in `docker-compose.yml` and the port in `.env`.
- **Tests fail with `database "tracker_test" does not exist`**: the Docker volume was created before the test database was added, and Docker only runs its setup script on an empty volume. Run `docker compose down -v` and then `docker compose up -d`. This deletes the local data, so run `npm run db:setup` again afterwards.
- **The frontend shows "Cannot reach the server"**: the API (step 3) is not running.
- **Start again with clean data**: `npm run db:setup` in `tracker/server`.
