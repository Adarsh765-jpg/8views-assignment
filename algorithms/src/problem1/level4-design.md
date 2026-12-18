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

- Logins exactly 600 seconds apart.

- Inactive-user cleanup.

- Server restarts.

By using Redis, we can overcome the main limitation of Level 3 without significantly changing our detection logic.
