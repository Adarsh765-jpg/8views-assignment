# Approach

## For each problem you attempted

### Problem 1
- How I understood it (in my own words, including any assumptions I made): A burst of logins from one user in a short time may be someone guessing passwords. I need to spot 3 logins within 600 seconds, counting exactly 600 as inside. Assumptions:
  - Times are whole or decimal seconds.
  - In Level 3, logins for one user arrive in time order; a login older than the last one is rejected, not guessed at.
  - A warning means "this login just made the user cross the limit", not "this user is still suspicious", so a fast attack does not repeat the warning on every login. (A slower, steady one can: when old logins keep leaving the window, the count keeps landing on the limit again.)
- Options I considered, and why I picked this one:
  - Level 1: comparing every group of 3 logins is O(n³). Because the input is sorted, checking each login against the one two places back is enough: O(n).
  - Level 2: comparing every login with every other is O(n²). Grouping by user, then sorting and reusing Level 1, is O(n log n).
  - Level 3: keeping each user's full history grows memory forever. Keeping only the last `limit` times gives a constant cost per login and bounded memory, so I picked that.
  - Level 4: sticky routing loses history when a server fails, and PostgreSQL is heavy for short-lived data. I chose a shared Redis sorted set with a transaction.
- How far I got (which level) and what stopped me: Levels 1–3 in code (`algorithms/src/problem1`), Level 4 as a written design. Nothing stopped me.
- How I checked it works (tests, tricky inputs I tried): 39 Vitest tests:
  - Edge cases: no logins, one or two logins, exactly 600 seconds apart (inclusive), 601 seconds, logins at the same second, and unsorted input for Level 2.
  - The regression case `[0, 100, 200, 650]` → `[false, false, true, true]`.
  - Invalid settings and inputs: limit 1, `Infinity`, `NaN`, logins out of order.
  - Levels 1 and 2 are each compared with a slow, obviously correct version on 500 random inputs.
  - Bad times (`NaN`, `Infinity`) are rejected at every level instead of giving a wrong answer.
  - I also broke the code on purpose (for example `<=` changed to `<`, a missing sort) to confirm a test fails each time.
- Cost (Big-O) and where it would break at large scale:
  - Level 1: O(n) time, O(1) extra memory.
  - Level 2: O(n log n) for the sort, O(n) memory.
  - Level 3: O(limit) per login (constant for a small limit). Memory is O(users × limit), however many logins arrive, because only the last `limit` times per user are kept and `removeInactiveUsers` drops users who stopped logging in.
  - It breaks when one process is not enough, or when several servers each see only part of a user's logins. That is what the Level 4 design (Redis) solves.

#### Level 3: when a warning is raised (threshold-crossing behaviour)
`recordLogin` returns `true` only when a login makes the user **cross** the limit: the user was not suspicious just before this login, and is suspicious after it.

"Suspicious just before this login" is judged **at the new login's own time**, not at the time of the previous login. In other words: before adding the new login, are there already `limit` logins inside the window that ends at the new login's time? Because only the last `limit` timestamps are stored, this is a single check: `newLogin - oldestStored <= windowSeconds`.

Why: judging only the stored timestamps would treat an old burst as still active even after it has expired. Regression test `[0, 100, 200, 650]` gives `[false, false, true, true]`. At 650, the old group `[0, 100, 200]` is no longer inside the window (650 − 0 > 600), so `[100, 200, 650]` is a new crossing and is reported.

This differs from our earlier assumption that a continuous stream of logins always produces only one warning. With limit 3 and window 600, for a user logging in every `s` seconds:
- `s <= 200`: one warning for the whole stream. The user never drops below the limit between logins.
- `200 < s <= 300`: a warning on every login from the 3rd one on. Just before each login, only 2 logins are inside the window; the new login brings it back to 3, so every login is a new crossing.
- `s > 300`: no warnings. Three logins never fit inside 600 seconds.

In general: repeated warnings happen when `(limit − 1) × s <= windowSeconds < limit × s`.

Input rules:
- `limit` must be a whole number of at least 2. A limit of 1 would mean every login is suspicious, which is not a useful rule.
- `windowSeconds` must be a finite number, 0 or more. `Infinity` is rejected.
- Login times and the cleanup time must be finite numbers. `NaN` would make every comparison false and silently break detection, so it is rejected with an error.

Cleanup assumption: `removeInactiveUsers(now)` assumes no future login will arrive with a time earlier than `now`. Once a user is removed, the detector no longer knows their newest login, so a late login older than that would not be rejected as out-of-order. It would be treated as a fresh start for that user.

#### Level 4: running on 3 servers (written design)
Full design: [`algorithms/src/problem1/level4-design.md`](algorithms/src/problem1/level4-design.md).

Summary: each server's in-memory `Map` only sees the logins that reach that server, so a burst spread across servers is missed. I chose a shared Redis store: one sorted set per user, holding login times as scores and unique event ids as members. Each login runs `ZCOUNT`, `ZADD`, `ZREMRANGEBYSCORE` (drop logins older than the window), `ZREMRANGEBYRANK` (keep only the newest `limit` logins, so memory stays O(users × limit)) and `EXPIRE` together in one `MULTI`/`EXEC` transaction, and the user has crossed the limit when the count before the login was `limit − 1`. I rejected sticky routing by user, because history is lost when a server fails and load balancers do not route on login form data.

### Problem 2
- How I understood it (in my own words, including any assumptions I made): Busy times come unsorted and can overlap. I have to find free time inside 09:00–18:00 (540 to 1080 minutes), then the earliest slot where everyone is free, then, if there is none, the slot where most people are free. Assumptions:
  - End times are exclusive: a meeting 9:00–10:00 leaves 10:00 free, so back-to-back meetings leave no gap.
  - Times are whole minutes from 0 to 1440. Invalid input (start ≥ end, fractions) gives a clear error instead of being rounded.
  - No participants is an error, and the duration must be a whole number of minutes, at least 1.
  - If nobody can attend any slot, the answer is `null`.
- Options I considered, and why I picked this one:
  - Level 1: marking each of the 540 minutes as busy or free is simple but ties the code to minutes. Sorting and merging intervals is O(n log n) and works with any time unit, so I used it.
  - Level 2: I put everyone's busy times in one list and reused Level 1, because a minute is free for everyone exactly when nobody is busy then.
  - Level 3: checking every start minute against every person is O(people × minutes × blocks). A difference array counts, for each start minute, how many people are free for the whole meeting in one pass, which is fast enough for 500 people (about 7 ms).
- How far I got (which level) and what stopped me: Levels 1–3 in code (`algorithms/src/problem2`), Level 4 as a written design. Nothing stopped me.
- How I checked it works (tests, tricky inputs I tried): 38 Vitest tests:
  - Edge cases: no busy times, busy all day, overlapping, nested and touching blocks (end times are exclusive, so 9:00–10:00 and 10:00–11:00 leave no gap), and blocks partly or fully outside 09:00–18:00.
  - Invalid input: start ≥ end, values outside 0–1440, fractions.
  - Level 2: no participants, a slot exactly `d` long, no slot at all.
  - Level 3: ties (the earliest wins), and a meeting that nobody can attend (`null`).
  - Every level is cross-checked against a minute-by-minute brute force on random schedules.
  - Measured at 500 people × 30 blocks: about 5 ms (Level 2) and 7 ms (Level 3).
- Cost (Big-O) and where it would break at large scale:
  - Level 1: O(n log n) for the sort.
  - Level 2: O(P + N log N), where P is the number of people and N is all busy times together.
  - Level 3: O(P + N log N) plus O(F + W) for the counting (P = people, F = free blocks, W = the 1,081 minute slots from 0 to 18:00, a constant), with O(N + W) memory.
  - Minutes are a fixed small range, so the difference array stays tiny. Searching many days, or using seconds instead of minutes, would make W large. I would then sweep over the block edges instead of every minute.

#### Level 4: time zones and per-person working hours (written design)
Full design: [`algorithms/src/problem2/level4-design.md`](algorithms/src/problem2/level4-design.md).

Summary: convert everyone's working hours and busy times to one shared UTC timeline for the chosen date, using the person's time zone name (not a fixed offset, because daylight saving changes it). Each person's free blocks are then their own working window minus their busy times. The Level 3 counting finds the earliest slot for everyone, or the slot for the most people. The slot is converted back to each person's local time for display. The main code change is that the working window becomes a parameter per person instead of the fixed 09:00–18:00.

### Problem 4
- How I understood it (in my own words, including any assumptions I made): An agency manages clients and their tasks, and two agencies share one database without ever seeing each other's data. Assumptions:
  - Archived clients are kept but read-only: their tasks cannot be added or changed.
  - Due dates are plain dates with no time.
  - "Overdue" is judged by one configured time zone.
  - A done task cannot be reopened while a task that depends on it has already started.
- Options I considered, and why I picked this one:
  - Pagination: OFFSET gets slower the deeper the page (11 ms at page 2,000 against 0.7 ms for keyset), so I used keyset pagination on (name, id).
  - Login: a token in localStorage can be stolen by any script on the page, so the JWT goes in an HttpOnly cookie. Against CSRF I used a custom header plus an Origin check, which needs no extra package.
  - Dependency races: SERIALIZABLE transactions need retry logic, so I lock the client's row instead. That is simpler and only makes changes to the same client wait.
  - Cycle check: an iterative depth-first search, because recursion could overflow on a very long chain.
  - Password hashing: bcryptjs instead of native bcrypt, so installing never needs a compiler.
- How far I got (which level) and what stopped me: All four levels: Level 1 (clients and tasks), Level 2 (validation, keyset pagination, indexes measured at 50,000 clients), Level 3 (login with agency isolation, task dependencies) and Level 4 (overdue-task dashboard). Details for each level are below.
- How I checked it works (tests, tricky inputs I tried):
  - 169 server tests (Vitest + Supertest) against a real PostgreSQL test database, including:
    - validation: empty or 201-character names, `2026-02-30`, bad JSON;
    - pagination: same-name clients, an exactly full last page, damaged cursors;
    - security: every endpoint tried by the other agency, forged, unsigned and expired tokens, missing CSRF header, wrong origin;
    - dependencies: direct, multiple, indirect and circular, a blocked task jumping to done, concurrent requests;
    - dashboard: a task due today, paused and archived clients;
    - races replayed exactly: a second database connection holds the client lock while a request waits (archive vs new task or rename, a task started while a prerequisite is being added);
    - odd input that used to cause a 500: the NUL character, ids too big for an integer, broken %-encoding, a body over 100 KB.
  - For the important rules I removed the check on purpose and confirmed a test fails, including the row lock.
  - I also clicked through the frontend in a headless browser for every level, logged in as both agencies.
- Cost (Big-O) and where it would break at large scale:
  - A client page costs O(log n + page size) through the index, whatever the page number: 0.7 ms at 50,000 clients.
  - Searching inside names (`ILIKE '%text%'`) is a full scan, about 20 ms at 50,000 clients. A trigram index would be the fix at around 500,000.
  - The cycle check is O(V + E) over one client's tasks.
  - The dashboard counts scan the agency's tasks: 82 ms at 150,000. Far beyond that I would cache the counts.

#### Level 2: pagination and indexes (measured)
Keyset pagination ordered by `(name, id)`: each page asks for clients after the last one seen, `WHERE (name, id) > (cursorName, cursorId) ORDER BY name, id LIMIT 21`. The id breaks ties between clients with the same name, so no client is skipped or repeated. Unlike `OFFSET`, the database never reads and throws away earlier rows.

Indexes:
- `clients (agency_id, name, id) WHERE archived_at IS NULL`: matches the list query exactly (one agency, not archived, in name order). Partial, so archived clients take no space.
- `tasks (client_id, due_date, id)`: PostgreSQL does not index foreign keys automatically. Without it, every client page scans all tasks.

Measured with `npm run db:benchmark` on 50,000 clients (47,555 not archived) and 150,000 tasks. Median of 15 runs:

| Query | With indexes | Without indexes |
|---|---|---|
| First page | 0.69 ms (reads 21 rows) | 11.3 ms (reads 50,000 rows and sorts) |
| Page at client 40,000, keyset | 0.66 ms (reads 21 rows) | 7.3 ms |
| Page at client 40,000, OFFSET (comparison) | 11.1 ms (reads 40,021 rows) | 107 ms |
| Search "ocean" (common) | 1.27 ms | 21 ms |
| Search "zzz" (no match) | 19 ms (full scan) | 19 ms |
| One client's tasks | 0.51 ms (reads 3 rows) | 7.7 ms (reads 150,000 rows) |

Decision on search: `ILIKE '%text%'` cannot use a normal index, so a rare or missing search word scans every client (about 20 ms at 50,000). That is acceptable at this size, so I did not add a trigram (`pg_trgm`) index. It would become worth adding at roughly 500,000 clients, where the scan would take about 200 ms. Common words stay fast because matches are found early while reading in name order.

`ORDER BY name, id` must keep the `id` even though no test fails without it: the index happens to return same-name clients in id order, but without `id` in `ORDER BY`, PostgreSQL is free to return them in any order if it chooses a different plan.

#### Level 3a: login and keeping agencies apart
- **Login.** `POST /api/auth/login` checks the password with bcrypt (bcryptjs: the same algorithm in plain JavaScript, so installing needs no native build). A wrong email and a wrong password get the same message. For an unknown email the server still checks the password against a dummy hash, so both take about the same time: the difference is small, though not exactly zero, which makes guessing which emails have accounts much harder.
- **Token.** A JWT (HS256, signed with `JWT_SECRET`) holds the user id and agency id and expires after 8 hours. It is stored in a cookie marked `HttpOnly` (page JavaScript cannot read it), `SameSite=Lax`, and `Secure` in production (HTTPS only).
- **Agency comes only from the verified token.** `requireAuth` checks the signature and expiry, accepts only HS256, and puts `agencyId` in `res.locals`. Every query filters by it. Ids sent in the body or URL never choose the agency, and another agency's client or task gives the same 404 as one that does not exist.
- **CSRF.** Requests that change data must send `X-Requested-With`, and when the browser sends an `Origin` header it must be our frontend (`APP_ORIGIN`). A form on another site cannot add a custom header. A script on another site cannot either, because the API allows no cross-origin requests. Together with `SameSite=Lax`, this needs no extra package.
- **Tests.** `isolation.test.ts` logs in as both agencies and tries every endpoint against the other agency's data, checking straight in the database that nothing changed. `auth.test.ts` covers forged, unsigned (`alg: none`) and expired tokens, and missing CSRF headers and wrong origins. I removed each protection in turn, and a test failed every time.

Known limitations (chosen to keep it simple):
- **Logout** only deletes the cookie. A token copied before logout stays valid until it expires (at most 8 hours), because there is no server-side list of revoked tokens.
- **No refresh tokens.** Users log in again after 8 hours.
- **No limit on login attempts.** A production version should add rate limiting per IP address and per account.
- **Deleted users.** A user removed from the database keeps access until the token expires. `/api/auth/me` does check the database, but other routes trust the token.
- **Changing `JWT_SECRET`** logs everyone out, which is also the emergency way to revoke every token.

#### Level 3b: task dependencies
- **Storage.** The `task_dependencies (task_id, depends_on_task_id)` table means "task_id waits for depends_on_task_id". Its primary key blocks duplicates, a CHECK blocks self-dependency, and both columns are foreign keys with `ON DELETE CASCADE`.
- **Rules (`services/tasks.ts`):**
  - A task can only become *in progress* or *done* when every prerequisite is done, so a blocked task cannot skip straight to done.
  - A done task cannot be reopened while a task that depends on it has started.
  - A new dependency is rejected when it:
    - points to the task itself or duplicates an existing one;
    - points to another client's task (400), or to another agency's task (the same 404 as a missing task);
    - would create a cycle;
    - gives an already-started task a prerequisite that is not done.
  - Together these keep one rule true at all times: no started task ever has an unfinished prerequisite. That is why only direct prerequisites need checking: a done prerequisite was itself only allowed to start once its own prerequisites were done.
- **Cycle check (`services/dependencyGraph.ts`).** Adding "A waits for B" creates a cycle exactly when B already waits for A, directly or indirectly. A depth-first search starts at B, follows "waits for" links and looks for A. It runs on the client's own dependencies only, because dependencies never cross clients. Cost: O(V + E) for that client's tasks. It uses its own stack instead of recursion, so a 100,000-task chain is fine. A brute-force check over 300 random graphs agrees with it.
- **Concurrency.** Every dependency or status change runs in a transaction that first locks the client's row (`SELECT … FOR UPDATE OF clients`). Changes for one client therefore run one at a time, while different clients never wait for each other. Without the lock, two requests can both pass the checks and together break the rules. The tests do this: they send "A waits for B" and "B waits for A" at the same moment 15 times, and "start the task" together with "reopen its prerequisite". With the lock removed, both tests fail.
- **Frontend.** Each task shows a *Blocked* badge and its prerequisites as chips (✓ done, ○ not done). The chips have × to remove one, and a dropdown adds one. The server checks every rule and its message is shown under the task. After any change the task list is reloaded, because one change can block or unblock other tasks.

#### Level 4: overdue-task dashboard
- **Definitions.**
  - *Overdue*: the due date is before today, the status is not done, and the client is not archived. A task due today is not overdue yet.
  - *Outstanding*: not done, and the client is not archived.
  - *Active clients*: status `active` and not archived, so paused clients are not counted.
- **"Today".** Today's date is worked out on the server in one configured time zone, `APP_TIMEZONE` (default UTC), so every user of the agency sees the same list. Due dates are plain `DATE`s, so the comparison is date against date and has no time-of-day problems. For example, at 21:30 UTC on 18 Dec it is already 19 Dec in India; with the default UTC the dashboard still says 18 Dec, and `APP_TIMEZONE=Asia/Kolkata` changes that.
- **Grouping.** One query returns overdue tasks oldest first, and a `Map` groups them by client in that order. So the client with the most overdue task comes first, and each task shows how many days late it is.
- **Size.** The counts are always exact, but the list shows at most the 200 most overdue tasks ("showing 200 of N"). With the 50k seed about 91,000 tasks were overdue when I measured (the seed's due dates are fixed in 2026, so this grows as days pass), which would be far too much for one page. Measured on 50,000 clients and 150,000 tasks: 82 ms for the whole dashboard and a 35 KB response. The counts scan every task, and that is the right plan here because most rows match. At much larger sizes I would cache the counts for a minute or keep running totals.
- **Why it is useful for an agency.** With many clients, problems hide inside individual projects. This page answers "what is late, for whom, and by how much?" without opening every client. It helps decide what to do first and which client to warn about delays. The counts also show the workload at a glance.

## How I used AI
- Tools used: Claude Code (Claude) in the terminal, for planning, writing code and tests, and running checks. [Add any other tools you used.]
- 2–3 important prompts I gave and what I did with the answer:
  1. "We must make a plan before jumping forward to the coding", then "divide the plan into phases" and "after every phase check if everything is right". I reviewed and rewrote the plan, and approved each phase before it was built.
  2. For Problem 1 Level 3, I asked for the user's suspicious state to be judged at the new login's time, with the regression test `[0, 100, 200, 650]` → `[false, false, true, true]`, and for the different warning behaviour to be documented. I kept the change after checking the steady-stream analysis.
  3. I listed the final design decisions myself: warnings only on crossing the limit, whole minutes, keyset pagination, read-only archived clients, the reopen rule, row locking, the DATE type, and a JWT in an HttpOnly cookie with CSRF protection and no refresh tokens. The AI implemented them, and I checked each against the plan.
- One thing the AI got wrong or that I changed, and how I noticed:
  - The AI started writing code before showing me a plan. I stopped it and had it delete that work.
  - Its first Level 3 version decided "was the user already suspicious?" from the stored timestamps only, so an old burst that had already expired still counted. I noticed while reviewing the logic and asked for the `[0, 100, 200, 650]` test, which proved the difference.
  - Its validation also accepted `Infinity` as a window and `NaN` as a time. I asked for `Number.isFinite` checks.

## If I had one more week
- What I would improve first, and why:
  1. Login hardening: a limit on login attempts per IP address and per account, and a way to revoke tokens (a token version per user), because right now a stolen token works until it expires.
  2. Continuous integration that runs all tests and the type check on every push, so nothing breaks unnoticed.
  3. An activity history (who changed which task and when), which an agency needs when a client asks what happened.

## Time spent
- Roughly how many hours, per problem: [fill in your real hours]
  - Problem 1: [ ] hours
  - Problem 2: [ ] hours
  - Problem 4: [ ] hours
