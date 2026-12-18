// Problem 1, Level 2: find every suspicious user among many users' logins.

import { hasSuspiciousLogins } from "./level1";

export interface Login {
  userId: string;
  at: number; // time in seconds
}

/**
 * Returns the ids of every user with LOGIN_LIMIT logins within WINDOW_SECONDS.
 * Logins can be in any order. Ids are returned in the order each user first
 * appears in the input. The input array is not changed.
 *
 * Steps:
 *   1. Group login times by user (one pass, using a Map).
 *   2. Sort each user's times.
 *   3. Reuse Level 1 on each user's sorted times.
 *
 * Time: O(n log n) because of sorting. Extra memory: O(n) for the grouped times.
 */
export function findSuspiciousUsers(logins: Login[]): string[] {
  const timesByUser = groupTimesByUser(logins);
  const suspiciousUsers: string[] = [];

  for (const [userId, times] of timesByUser) {
    times.sort((a, b) => a - b);

    if (hasSuspiciousLogins(times)) {
      suspiciousUsers.push(userId);
    }
  }

  return suspiciousUsers;
}

function groupTimesByUser(logins: Login[]): Map<string, number[]> {
  const timesByUser = new Map<string, number[]>();

  for (const login of logins) {
    const times = timesByUser.get(login.userId);

    if (times === undefined) {
      timesByUser.set(login.userId, [login.at]);
    } else {
      times.push(login.at);
    }
  }

  return timesByUser;
}
