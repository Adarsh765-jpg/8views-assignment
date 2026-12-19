# Approach

## Problems I attempted

### Problem 1 — Suspicious logins

#### How I understood it
Three logins by the same user within 600 seconds may indicate suspicious activity. I count exactly 600 seconds as inside the window and allow logins at the same time.

#### My approach
- Level 1: Since the timestamps are sorted, I compare each login with the one two positions before it instead of checking every possible group of three.
- Level 2: I group timestamps by user using a Map, sort them, and reuse Level 1.
- Level 3: I store only the last limit timestamps per user rather than their entire history. A warning is raised only when the user crosses the threshold, checked at the incoming login's time. The limit (at least 2) and non-negative window are configurable. Out-of-order events are rejected, and inactive users can be removed.
- Level 4: Separate servers would have incomplete login histories. I would use a shared Redis sorted set, with unique event IDs, expiry that preserves the inclusive boundary, and atomic updates. This assumes events are processed in order; late events and Redis failures need further handling.

#### Complexity and how I tested it

| Level | Time | Extra space | Test cases |
|---|---|---|---|
| 1 | O(n) | O(1) | Empty input, 600/601 seconds, duplicate timestamps |
| 2 | O(n log n) | O(n) | Multiple users, unsorted input, invalid times |
| 3 | O(L) per login | O(U × L) | Repeated bursts, custom settings, cleanup, one million logins |
| 4 (design) | Amortized O(log L), worst case O(L) per login | O(U × L) | Proposed: simultaneous logins across servers, expiry and inclusive boundaries, restarts |

n = number of logins, L = login limit, U = tracked users. A larger limit would make array removal slower; multiple servers require shared state.

Progress: I completed Levels 1–3 (39 passing tests) and [explained Level 4 in writing](algorithms/src/problem1/level4-design.md).

### Problem 2 — First free meeting slot

#### How I understood it
Find the earliest meeting time when everyone is free. If there is no such slot, find one that the most people can attend for the entire meeting.

I use whole minutes, working hours of 09:00–18:00 and exclusive end times. Invalid inputs are rejected, ties go to the earliest slot and no suitable slot returns null.

#### My approach
- Level 1: I sort, clip and merge busy intervals, then return the gaps.
- Level 2: I combine everyone's busy intervals and reuse Level 1 to find the first gap long enough.
- Level 3: Instead of checking every person at every minute, I use a difference array to count valid meeting start times. For example, someone free from 10:00 to 11:00 can start a 30-minute meeting between 10:00 and 10:30.
- Level 4: I would convert each person's working hours and busy times to UTC using their time zone and the scheduling date, then reuse the scheduling logic.

#### Complexity and how I tested it

| Level | Time | Extra space |
|---|---|---|
| 1 | O(n log n) | O(n) |
| 2 | O(P + N log N) | O(N) |
| 3 | O(P + N log N + F + W) | O(N + W) |
| 4 (design) | O(P + N log N + R) | O(N + R) |

n = one person's busy blocks, N = total busy blocks, P = participants, F = free blocks, W = counting array size, R = search range in minutes.

I used tests covering overlapping intervals, fully booked schedules, exact-size gaps, invalid inputs and ties, including a Level 3 test with 500 people and 30 busy blocks each. For Level 4, I would test daylight-saving changes and overnight shifts. For much longer scheduling ranges, I would consider a sweep line.

Progress: I completed Levels 1–3 (38 passing tests) and [explained Level 4 in writing](algorithms/src/problem2/level4-design.md).

### Problem 4 — Client and task tracker

#### How I understood it
An agency needs to manage clients, track tasks and identify overdue work. Agencies must not be able to access each other's data. Archived clients are hidden from the main list and read-only. A task due today is not overdue.

#### My approach
- Structure: React, Express, TypeScript and PostgreSQL. I kept business logic in services rather than routes, and used Zod for input validation.
- Pagination: Keyset pagination uses the client's name and ID as a cursor. Unlike OFFSET, it does not need to skip all previous rows. The client index on (agency_id, name, id) excludes archived clients; the task index on (client_id, due_date, id) supports task lookups.
- Authentication: I chose JWTs in HttpOnly cookies instead of localStorage, with CSRF protection. The server uses the agency ID from the verified token to scope queries. Other agencies' records return 404.
- Dependencies: I used depth-first search to reject circular dependencies. Tasks cannot start or finish until their prerequisites are done. Transactions and client-row locks prevent simultaneous updates from breaking these rules.
- Dashboard: I chose an overdue dashboard because agencies should be able to see late work without opening every client's page.

#### How I tested it, performance and limitations
169 backend tests passed, covering validation, agency isolation, pagination, dependencies and concurrent updates. TypeScript checks and the frontend build also passed in the independent project review.

With around 50,000 clients, the page at client 40,000 took 0.66 ms with keyset pagination, compared with 11.1 ms using OFFSET (the benchmark in the [README](README.md)). Indexed pagination costs roughly O(log n + page size); cycle detection costs O(V + E) time and space (tasks and dependencies).

Substring search may still scan the table. Copied JWTs remain valid until expiry. During the review, I found a rename/pagination bug: a renamed client stayed in its old place and could appear twice after "Load more". I fixed it by reloading the list from the first page after a rename, and checked the fix with 50,000 clients.

Progress: I completed all four levels, including the overdue dashboard and Docker setup.

## How I used AI
I used Claude Code for planning, implementation and tests, and ChatGPT to understand the problems, review decisions and check the project and documentation.

Some important prompts:
1. Improve the plan without making the code unnecessarily complicated — helped me split the work into manageable phases.
2. Explain how sliding windows and multiple users work — helped me understand why a Map and recent timestamps were enough.
3. Compare HttpOnly cookies with localStorage — helped me choose cookies and understand the security trade-offs.

During AI-assisted review, we found that the initial login detector could miss a new threshold crossing after an old login expired. The logic was corrected to check both states at the incoming login's time, and a regression test was added.

## If I had one more week
I would add login rate limiting, token revocation, automated checks on every push and an activity history. I would prioritize reliability and security over adding more UI features.

## Time spent
- Problem 1: 1 hour 30 minutes
- Problem 2: 1 hour 30 minutes
- Problem 4: 2 hours 30 minutes
- Total: 5 hours 30 minutes
