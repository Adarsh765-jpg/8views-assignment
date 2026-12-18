# Approach

## For each problem you attempted

### Problem 1
- How I understood it (in my own words, including any assumptions I made):
- Options I considered, and why I picked this one:
- How far I got (which level) and what stopped me:
- How I checked it works (tests, tricky inputs I tried):
- Cost (Big-O) and where it would break at large scale:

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

Summary: each server's in-memory `Map` only sees the logins that reach that server, so a burst spread across servers is missed. I chose a shared Redis store: one sorted set per user, holding login times as scores and unique event ids as members. Each login runs `ZCOUNT`, `ZADD`, `ZREMRANGEBYSCORE` and `EXPIRE` together in one `MULTI`/`EXEC` transaction, and the user has crossed the limit when the count before the login was `limit − 1`. I rejected sticky routing by user, because history is lost when a server fails and load balancers do not route on login form data.

### Problem 2
- How I understood it (in my own words, including any assumptions I made):
- Options I considered, and why I picked this one:
- How far I got (which level) and what stopped me:
- How I checked it works (tests, tricky inputs I tried):
- Cost (Big-O) and where it would break at large scale:

#### Level 4: time zones and per-person working hours (written design)
Full design: [`algorithms/src/problem2/level4-design.md`](algorithms/src/problem2/level4-design.md).

Summary: convert everyone's working hours and busy times to one shared UTC timeline for the chosen date, using the person's time zone name (not a fixed offset, because daylight saving changes it). Each person's free blocks are then their own working window minus their busy times. The Level 3 counting finds the earliest slot for everyone, or the slot for the most people. The slot is converted back to each person's local time for display. The main code change is that the working window becomes a parameter per person instead of the fixed 09:00–18:00.

### Problem 4
- How I understood it (in my own words, including any assumptions I made):
- Options I considered, and why I picked this one:
- How far I got (which level) and what stopped me:
- How I checked it works (tests, tricky inputs I tried):
- Cost (Big-O) and where it would break at large scale:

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

## How I used AI
- Tools used:
- 2–3 important prompts I gave and what I did with the answer:
- One thing the AI got wrong or that I changed, and how I noticed:

## If I had one more week
- What I would improve first, and why:

## Time spent
- Roughly how many hours, per problem:
