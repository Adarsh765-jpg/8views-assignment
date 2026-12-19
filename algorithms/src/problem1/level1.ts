// Problem 1, Level 1: does one user have 3 logins within 600 seconds?

export const LOGIN_LIMIT = 3;
export const WINDOW_SECONDS = 600;

/**
 * Returns true if any LOGIN_LIMIT logins happen within WINDOW_SECONDS (inclusive).
 *
 * Assumes `sortedTimes` is sorted ascending (the problem guarantees this).
 *
 * Because the times are sorted, the closest group of 3 logins is always
 * 3 neighbours. So we only compare each login with the one 2 places before it.
 *
 * Throws on a time that is not a finite number (NaN, Infinity): any comparison
 * with NaN is false, so it would silently give a wrong answer.
 *
 * Time: O(n). Extra memory: O(1).
 */
export function hasSuspiciousLogins(sortedTimes: number[]): boolean {
  for (const time of sortedTimes) {
    if (!Number.isFinite(time)) {
      throw new Error(`Invalid login time: ${time}`);
    }
  }
  const gap = LOGIN_LIMIT - 1; // distance between first and last login of a group

  for (let i = gap; i < sortedTimes.length; i++) {
    const firstLogin = sortedTimes[i - gap];
    const lastLogin = sortedTimes[i];

    if (lastLogin - firstLogin <= WINDOW_SECONDS) {
      return true;
    }
  }

  return false;
}
