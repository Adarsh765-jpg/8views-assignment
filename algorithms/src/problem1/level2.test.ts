import { describe, expect, it } from "vitest";
import { findSuspiciousUsers, Login } from "./level2";

describe("Problem 1 Level 2: findSuspiciousUsers", () => {
  it("returns an empty list for no logins", () => {
    expect(findSuspiciousUsers([])).toEqual([]);
  });

  it("finds a suspicious user whose logins are out of order", () => {
    const logins = [
      { userId: "a", at: 600 },
      { userId: "a", at: 0 },
      { userId: "a", at: 500 },
    ];
    expect(findSuspiciousUsers(logins)).toEqual(["a"]);
  });

  it("returns only the suspicious users when users are mixed together", () => {
    const logins = [
      { userId: "a", at: 600 },
      { userId: "b", at: 10 },
      { userId: "a", at: 0 },
      { userId: "c", at: 100 },
      { userId: "a", at: 500 },
      { userId: "b", at: 5000 },
      { userId: "c", at: 200 },
      { userId: "c", at: 300 },
    ];
    expect(findSuspiciousUsers(logins)).toEqual(["a", "c"]);
  });

  it("does not flag a user just because their logins arrive out of order", () => {
    // Sorted: [0, 1000, 2000], too spread out. Without sorting, 1000 - 2000 = -1000
    // would wrongly look like a burst.
    const logins = [
      { userId: "a", at: 2000 },
      { userId: "a", at: 0 },
      { userId: "a", at: 1000 },
    ];
    expect(findSuspiciousUsers(logins)).toEqual([]);
  });

  it("does not combine logins from different users", () => {
    // 3 logins within 600 seconds overall, but each user has only one
    const logins = [
      { userId: "a", at: 0 },
      { userId: "b", at: 1 },
      { userId: "c", at: 2 },
    ];
    expect(findSuspiciousUsers(logins)).toEqual([]);
  });

  it("ignores users with fewer than 3 logins", () => {
    const logins = [
      { userId: "a", at: 0 },
      { userId: "a", at: 1 },
    ];
    expect(findSuspiciousUsers(logins)).toEqual([]);
  });

  it("returns an empty list when nobody is suspicious", () => {
    const logins = [
      { userId: "a", at: 0 },
      { userId: "a", at: 301 },
      { userId: "a", at: 602 },
      { userId: "b", at: 0 },
      { userId: "b", at: 1000 },
      { userId: "b", at: 2000 },
    ];
    expect(findSuspiciousUsers(logins)).toEqual([]);
  });

  it("does not change the input array", () => {
    const logins = [
      { userId: "a", at: 600 },
      { userId: "a", at: 0 },
      { userId: "a", at: 500 },
    ];
    const copy = structuredClone(logins);
    findSuspiciousUsers(logins);
    expect(logins).toEqual(copy);
  });

  it("rejects a NaN login time instead of wrongly flagging the user", () => {
    // The real times 736, 1290, 1968, 2160 have no 3 logins within 600 s.
    const logins = [1290, NaN, 736, 2160, 1968].map((at) => ({ userId: "a", at }));
    expect(() => findSuspiciousUsers(logins)).toThrow("Invalid login time for user a: NaN");
  });

  it("agrees with a slow brute-force check on random inputs", () => {
    for (let run = 0; run < 500; run++) {
      const logins = randomLogins();
      expect(findSuspiciousUsers(logins).sort()).toEqual(bruteForce(logins).sort());
    }
  });

  it("handles 1 million logins quickly", () => {
    const logins: Login[] = [];
    for (let i = 0; i < 1_000_000; i++) {
      // 10,000 users, each logging in once every 100,000 seconds: nobody is suspicious
      logins.push({ userId: `user${i % 10_000}`, at: i * 10 });
    }
    logins.push({ userId: "attacker", at: 5 }, { userId: "attacker", at: 6 }, { userId: "attacker", at: 7 });

    const start = performance.now();
    const result = findSuspiciousUsers(logins);
    const ms = performance.now() - start;

    expect(result).toEqual(["attacker"]);
    expect(ms).toBeLessThan(2000);
  });
});

// For each user, checks every group of 3 of their logins. Only used to verify the fast version.
function bruteForce(logins: Login[]): string[] {
  const suspicious = new Set<string>();
  for (let a = 0; a < logins.length; a++) {
    for (let b = a + 1; b < logins.length; b++) {
      for (let c = b + 1; c < logins.length; c++) {
        const sameUser = logins[a].userId === logins[b].userId && logins[b].userId === logins[c].userId;
        if (!sameUser) continue;
        const times = [logins[a].at, logins[b].at, logins[c].at];
        if (Math.max(...times) - Math.min(...times) <= 600) suspicious.add(logins[a].userId);
      }
    }
  }
  return [...suspicious];
}

function randomLogins(): Login[] {
  const count = Math.floor(Math.random() * 15);
  const logins: Login[] = [];
  for (let i = 0; i < count; i++) {
    logins.push({ userId: ["a", "b", "c"][Math.floor(Math.random() * 3)], at: Math.floor(Math.random() * 3000) });
  }
  return logins;
}
