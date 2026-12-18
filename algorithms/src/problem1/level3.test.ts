import { describe, expect, it } from "vitest";
import { LoginRateDetector } from "./level3";

const DEFAULT_SETTINGS = { limit: 3, windowSeconds: 600 };

// Records logins for one user and returns what recordLogin said for each.
function recordAll(detector: LoginRateDetector, times: number[], userId = "a"): boolean[] {
  return times.map((at) => detector.recordLogin({ userId, at }));
}

describe("Problem 1 Level 3: LoginRateDetector", () => {
  it("warns on the login that crosses the limit", () => {
    const detector = new LoginRateDetector(DEFAULT_SETTINGS);
    expect(recordAll(detector, [0, 10, 20])).toEqual([false, false, true]);
  });

  it("counts exactly windowSeconds as inside the window", () => {
    const detector = new LoginRateDetector(DEFAULT_SETTINGS);
    expect(recordAll(detector, [0, 300, 600])).toEqual([false, false, true]);
  });

  it("does not warn when the group is one second too wide", () => {
    const detector = new LoginRateDetector(DEFAULT_SETTINGS);
    expect(recordAll(detector, [0, 300, 601])).toEqual([false, false, false]);
  });

  it("does not warn again while the user stays suspicious", () => {
    const detector = new LoginRateDetector(DEFAULT_SETTINGS);
    expect(recordAll(detector, [0, 10, 20, 30, 40])).toEqual([false, false, true, false, false]);
  });

  it("warns again for a new burst after a quiet period", () => {
    const detector = new LoginRateDetector(DEFAULT_SETTINGS);
    expect(recordAll(detector, [0, 10, 20, 2000, 2010, 2020])).toEqual([false, false, true, false, false, true]);
  });

  // Regression: "was suspicious before this login" must be judged at the new
  // login's time. At 650, the old group [0, 100, 200] is no longer inside the
  // window (650 - 0 > 600), so the user is not suspicious before 650 and
  // [100, 200, 650] is a fresh crossing.
  it("judges the previous state at the new login's time (regression)", () => {
    const detector = new LoginRateDetector(DEFAULT_SETTINGS);
    expect(recordAll(detector, [0, 100, 200, 650])).toEqual([false, false, true, true]);
  });

  it("behaves as documented in APPROACH.md for steady streams of logins", () => {
    const stream = (spacing: number) => [0, 1, 2, 3, 4, 5].map((i) => i * spacing);

    // spacing <= 200: one warning for the whole stream
    expect(recordAll(new LoginRateDetector(DEFAULT_SETTINGS), stream(200))).toEqual([false, false, true, false, false, false]);
    // 200 < spacing <= 300: a warning on every login from the 3rd on
    expect(recordAll(new LoginRateDetector(DEFAULT_SETTINGS), stream(250))).toEqual([false, false, true, true, true, true]);
    expect(recordAll(new LoginRateDetector(DEFAULT_SETTINGS), stream(300))).toEqual([false, false, true, true, true, true]);
    // spacing > 300: never suspicious
    expect(recordAll(new LoginRateDetector(DEFAULT_SETTINGS), stream(301))).toEqual([false, false, false, false, false, false]);
  });

  it("uses a custom limit and window", () => {
    const detector = new LoginRateDetector({ limit: 5, windowSeconds: 60 });
    expect(recordAll(detector, [0, 10, 20, 30, 40])).toEqual([false, false, false, false, true]);

    const strict = new LoginRateDetector({ limit: 2, windowSeconds: 0 });
    expect(recordAll(strict, [100, 101, 101])).toEqual([false, false, true]);
  });

  it("handles logins at the same second", () => {
    const detector = new LoginRateDetector(DEFAULT_SETTINGS);
    expect(recordAll(detector, [5, 5, 5])).toEqual([false, false, true]);
  });

  it("keeps each user separate", () => {
    const detector = new LoginRateDetector(DEFAULT_SETTINGS);
    const results = [
      detector.recordLogin({ userId: "a", at: 0 }),
      detector.recordLogin({ userId: "b", at: 1 }),
      detector.recordLogin({ userId: "a", at: 2 }),
      detector.recordLogin({ userId: "b", at: 3 }),
      detector.recordLogin({ userId: "c", at: 4 }),
      detector.recordLogin({ userId: "a", at: 5 }),
    ];
    expect(results).toEqual([false, false, false, false, false, true]);
  });

  it("rejects an out-of-order login", () => {
    const detector = new LoginRateDetector(DEFAULT_SETTINGS);
    detector.recordLogin({ userId: "a", at: 100 });
    expect(() => detector.recordLogin({ userId: "a", at: 99 })).toThrow("Out-of-order");
  });

  it("rejects invalid settings", () => {
    expect(() => new LoginRateDetector({ limit: 1, windowSeconds: 600 })).toThrow("limit");
    expect(() => new LoginRateDetector({ limit: 2.5, windowSeconds: 600 })).toThrow("limit");
    expect(() => new LoginRateDetector({ limit: 3, windowSeconds: -1 })).toThrow("windowSeconds");
    expect(() => new LoginRateDetector({ limit: 3, windowSeconds: NaN })).toThrow("windowSeconds");
    expect(() => new LoginRateDetector({ limit: 3, windowSeconds: Infinity })).toThrow("windowSeconds");
  });

  it("rejects invalid login times without storing them", () => {
    const detector = new LoginRateDetector(DEFAULT_SETTINGS);
    expect(() => detector.recordLogin({ userId: "a", at: NaN })).toThrow("Invalid login time");
    expect(() => detector.recordLogin({ userId: "a", at: Infinity })).toThrow("Invalid login time");
    expect(() => detector.recordLogin({ userId: "a", at: -Infinity })).toThrow("Invalid login time");
    expect(detector.trackedUserCount()).toBe(0);
    // The user is still detected normally afterwards.
    expect(recordAll(detector, [0, 10, 20])).toEqual([false, false, true]);
  });

  it("rejects an invalid cleanup time", () => {
    const detector = new LoginRateDetector(DEFAULT_SETTINGS);
    expect(() => detector.removeInactiveUsers(NaN)).toThrow("Invalid cleanup time");
  });

  it("removes users who have been inactive for longer than the window", () => {
    const detector = new LoginRateDetector(DEFAULT_SETTINGS);
    detector.recordLogin({ userId: "old", at: 0 });
    detector.recordLogin({ userId: "recent", at: 1000 });

    expect(detector.removeInactiveUsers(1200)).toBe(1); // "old": 1200 - 0 > 600
    expect(detector.trackedUserCount()).toBe(1);

    // A removed user starts fresh and is still detected correctly.
    expect(recordAll(detector, [5000, 5001, 5002], "old")).toEqual([false, false, true]);
  });

  it("stays fast and bounded in memory after 1 million logins", () => {
    const detector = new LoginRateDetector(DEFAULT_SETTINGS);
    const userCount = 1000;
    let warnings = 0;

    const start = performance.now();
    for (let i = 0; i < 1_000_000; i++) {
      // Each user logs in every 1000 seconds: never suspicious.
      if (detector.recordLogin({ userId: `user${i % userCount}`, at: i })) warnings++;
    }
    const ms = performance.now() - start;

    expect(warnings).toBe(0);
    expect(ms).toBeLessThan(2000);
    // Memory does not grow with the 1 million logins: at most users x limit timestamps.
    expect(detector.storedLoginCount()).toBeLessThanOrEqual(userCount * DEFAULT_SETTINGS.limit);
  });
});
