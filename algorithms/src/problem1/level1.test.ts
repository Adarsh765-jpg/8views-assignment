import { describe, expect, it } from "vitest";
import { hasSuspiciousLogins } from "./level1";

describe("Problem 1 Level 1: hasSuspiciousLogins", () => {
  it("returns false for no logins", () => {
    expect(hasSuspiciousLogins([])).toBe(false);
  });

  it("returns false for fewer than 3 logins", () => {
    expect(hasSuspiciousLogins([100])).toBe(false);
    expect(hasSuspiciousLogins([100, 101])).toBe(false);
  });

  it("counts exactly 600 seconds as inside the window", () => {
    expect(hasSuspiciousLogins([0, 300, 600])).toBe(true);
  });

  it("does not count 601 seconds", () => {
    expect(hasSuspiciousLogins([0, 300, 601])).toBe(false);
  });

  it("handles logins at the exact same second", () => {
    expect(hasSuspiciousLogins([5, 5, 5])).toBe(true);
  });

  it("finds a burst that happens late in the list", () => {
    expect(hasSuspiciousLogins([0, 1000, 2000, 5000, 5100, 5200])).toBe(true);
  });

  it("finds a burst when the first window does not match", () => {
    // 0..700 is too wide, but 500..1000 fits
    expect(hasSuspiciousLogins([0, 500, 700, 1000])).toBe(true);
  });

  it("returns false when logins are evenly spaced just too far apart", () => {
    expect(hasSuspiciousLogins([0, 301, 602, 903, 1204])).toBe(false);
  });

  it.each([[NaN], [Infinity], [-Infinity]])("rejects the login time %s instead of giving a wrong answer", (bad) => {
    expect(() => hasSuspiciousLogins([0, 100, bad])).toThrow("Invalid login time");
  });

  it("agrees with a slow brute-force check on random inputs", () => {
    for (let run = 0; run < 500; run++) {
      const times = randomSortedTimes();
      expect(hasSuspiciousLogins(times)).toBe(bruteForce(times));
    }
  });
});

// Checks every possible group of 3 logins. O(n^3), only used to verify the fast version.
function bruteForce(times: number[]): boolean {
  for (let a = 0; a < times.length; a++) {
    for (let b = a + 1; b < times.length; b++) {
      for (let c = b + 1; c < times.length; c++) {
        const span = Math.max(times[a], times[b], times[c]) - Math.min(times[a], times[b], times[c]);
        if (span <= 600) return true;
      }
    }
  }
  return false;
}

function randomSortedTimes(): number[] {
  const count = Math.floor(Math.random() * 10);
  const times: number[] = [];
  for (let i = 0; i < count; i++) {
    times.push(Math.floor(Math.random() * 3000));
  }
  return times.sort((x, y) => x - y);
}
