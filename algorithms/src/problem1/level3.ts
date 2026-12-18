// Problem 1, Level 3: live login stream with a configurable limit and window.

import type { Login } from "./level2";

export interface DetectorSettings {
  limit: number; // how many logins...
  windowSeconds: number; // ...within this many seconds (inclusive) is suspicious
}

/**
 * Keeps only each user's last `limit` login times. That is enough, because the
 * newest `limit` logins are always the closest group that ends at "now".
 *
 * recordLogin: O(limit) per login (effectively constant for a small limit).
 * Memory: O(users x limit), no matter how many logins have been recorded.
 */
export class LoginRateDetector {
  private limit: number;
  private windowSeconds: number;
  private recentLoginsByUser = new Map<string, number[]>();

  constructor(settings: DetectorSettings) {
    if (!Number.isInteger(settings.limit) || settings.limit < 2) {
      throw new Error(`limit must be a whole number of at least 2, got ${settings.limit}`);
    }
    if (!Number.isFinite(settings.windowSeconds) || settings.windowSeconds < 0) {
      throw new Error(`windowSeconds must be a finite number of 0 or more, got ${settings.windowSeconds}`);
    }
    this.limit = settings.limit;
    this.windowSeconds = settings.windowSeconds;
  }

  /**
   * Records one login. Returns true only if this login makes the user cross
   * the limit: they were not suspicious just before it, and they are now.
   */
  recordLogin(login: Login): boolean {
    if (!Number.isFinite(login.at)) {
      throw new Error(`Invalid login time for user ${login.userId}: ${login.at}`);
    }

    const recentLogins = this.recentLoginsByUser.get(login.userId) ?? [];

    const newestLogin = recentLogins[recentLogins.length - 1];
    if (newestLogin !== undefined && login.at < newestLogin) {
      throw new Error(`Out-of-order login for user ${login.userId}: ${login.at} is before ${newestLogin}`);
    }

    // Was the user already suspicious at the moment this login arrived?
    const wasSuspicious = this.isSuspicious(recentLogins, login.at);

    recentLogins.push(login.at);
    if (recentLogins.length > this.limit) {
      recentLogins.shift(); // drop the oldest, keep only the last `limit`
    }
    this.recentLoginsByUser.set(login.userId, recentLogins);

    const isSuspiciousNow = this.isSuspicious(recentLogins, login.at);

    return !wasSuspicious && isSuspiciousNow;
  }

  /**
   * Suspicious at time `now` = the stored logins include `limit` of them
   * inside the window that ends at `now`. Since we store at most `limit`
   * logins, that means: we have `limit` stored, and the oldest is recent enough.
   */
  private isSuspicious(recentLogins: number[], now: number): boolean {
    if (recentLogins.length < this.limit) {
      return false;
    }
    const oldestLogin = recentLogins[0];
    return now - oldestLogin <= this.windowSeconds;
  }

  /**
   * Forgets users whose newest login is older than the window. Their stored
   * logins can no longer affect any future decision. Returns how many were removed.
   *
   * Assumption: no future login will arrive with a time earlier than `now`.
   * Once a user is removed, we no longer know their newest login, so a late
   * login older than it would not be rejected as out-of-order.
   */
  removeInactiveUsers(now: number): number {
    if (!Number.isFinite(now)) {
      throw new Error(`Invalid cleanup time: ${now}`);
    }

    let removedCount = 0;
    for (const [userId, recentLogins] of this.recentLoginsByUser) {
      const newestLogin = recentLogins[recentLogins.length - 1];
      if (now - newestLogin > this.windowSeconds) {
        this.recentLoginsByUser.delete(userId);
        removedCount++;
      }
    }
    return removedCount;
  }

  /** Number of users currently stored. */
  trackedUserCount(): number {
    return this.recentLoginsByUser.size;
  }

  /** Total timestamps stored across all users. Used to check memory stays bounded. */
  storedLoginCount(): number {
    let total = 0;
    for (const recentLogins of this.recentLoginsByUser.values()) {
      total += recentLogins.length;
    }
    return total;
  }
}
