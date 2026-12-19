# Problem 1 – Level 4: Suspicious Login Detection Across Multiple Servers

## The problem

In Level 3, we use a Map to store the recent login timestamps of each user. This works fine when we have a single server.

However, if the application runs on three servers, each server will have its own Map. If a user's three login requests reach three different servers, each server will only know about one login, and the suspicious activity will go undetected.

We also lose the stored login history whenever a server restarts.

## Possible solutions

- Route users to the same server: We could send all requests from a particular user to the same server. However, if that server fails, the login history is lost.

- PostgreSQL: We could use a shared database, but performing database operations for temporary login data would add unnecessary load.

- Redis: We could use Redis as shared storage, allowing all three servers to access the same login history.

## My approach

I would choose Redis because it is fast, supports automatic data expiration and is suitable for storing temporary data.

Whenever a user logs in, the server would:

1. Retrieve the user's recent login count from Redis.
2. Add the new login timestamp.
3. Remove expired timestamps and retain only the latest required timestamps.
4. Check whether the user has just reached the suspicious login threshold.
5. Refresh the expiration time.
I would use Redis sorted sets to maintain timestamps in chronological order, with unique event IDs to distinguish logins occurring in the same second.

## Window edges and expiry

The window is inclusive, like Level 3: a login exactly `windowSeconds` old still counts.

Let `edge = now - windowSeconds`.

- Counting uses `ZCOUNT key edge +inf`. A plain number is an inclusive bound in Redis, so a login exactly at `edge` is counted.
- Old logins are removed with `ZREMRANGEBYSCORE key -inf (edge`. The `(` makes the bound exclusive, so a login exactly at `edge` is kept.
- `EXPIRE` is set to `windowSeconds + 1` seconds, rounded up, so the key never disappears while its newest login can still count.
- A 0-second window (only logins at the same second count) would give `EXPIRE 0`. Redis deletes a key straight away when its expiry is 0, so the `+ 1` above also keeps the key alive for that case.

## Assumption: logins arrive in time order

Level 3 rejects a login that is older than the user's newest one. Here I assume the same: each server stamps the login with its own clock when it arrives, and logins are processed in that order. A login that arrives a little late is still stored in the right place in the sorted set, but the check only looks at the window ending at that login, so a burst it would complete earlier may be reported late or not at all. Strict ordering would need one place that orders the events, such as a Redis Stream or a queue per user.

## Handling simultaneous requests

Two servers might process logins from the same user simultaneously, resulting in incorrect detection.

To prevent this, I would use Redis transactions so that the counting and updating operations cannot interfere with each other.

## Limitations

- Redis becoming unavailable would temporarily affect detection.

- Differences between server clocks could affect timestamp accuracy.

- Out-of-order login events would require additional handling.

## Complexity

- Amortized time complexity: O(log L).

- Worst-case time complexity: O(L).

- Space complexity: O(U × L).

Here, U represents the number of tracked users, and L represents the configured login threshold.

## Proposed test cases

- Logins received by different servers.

- Simultaneous login requests.

- Logins exactly 600 seconds apart, and a 0-second window.

- A login that arrives slightly out of order.

- Inactive-user cleanup.

- Server restarts.

By using Redis, we can overcome the main limitation of Level 3 without significantly changing our detection logic.
