import { describe, expect, it } from "vitest";
import { type DependencyEdge, wouldCreateCycle } from "../src/services/dependencyGraph";

/** edge(2, 1) = "task 2 depends on task 1" */
const edge = (taskId: number, dependsOnTaskId: number): DependencyEdge => ({ taskId, dependsOnTaskId });

describe("wouldCreateCycle", () => {
  it("allows a first dependency", () => {
    expect(wouldCreateCycle([], 2, 1)).toBe(false);
  });

  it("rejects a task depending on itself", () => {
    expect(wouldCreateCycle([], 1, 1)).toBe(true);
  });

  it("rejects a direct cycle: 2 waits for 1, then 1 would wait for 2", () => {
    expect(wouldCreateCycle([edge(2, 1)], 1, 2)).toBe(true);
  });

  it("rejects an indirect cycle: 3 -> 2 -> 1, then 1 would wait for 3", () => {
    expect(wouldCreateCycle([edge(2, 1), edge(3, 2)], 1, 3)).toBe(true);
  });

  it("allows a diamond, which has no cycle: 4 waits for 2 and 3, both wait for 1", () => {
    const edges = [edge(2, 1), edge(3, 1), edge(4, 2)];
    expect(wouldCreateCycle(edges, 4, 3)).toBe(false);
  });

  it("allows the same direction again further down a chain (3 -> 2 -> 1, add 3 -> 1)", () => {
    expect(wouldCreateCycle([edge(2, 1), edge(3, 2)], 3, 1)).toBe(false);
  });

  it("finds a cycle through one of several branches", () => {
    // 5 waits for 4 and 3; 3 waits for 2; 2 waits for 1. Adding 1 -> 5 closes 1 -> 5 -> 3 -> 2 -> 1.
    const edges = [edge(5, 4), edge(5, 3), edge(3, 2), edge(2, 1)];
    expect(wouldCreateCycle(edges, 1, 5)).toBe(true);
    expect(wouldCreateCycle(edges, 4, 5)).toBe(true); // 4 <- 5 already, so 4 -> 5 is a cycle
    expect(wouldCreateCycle(edges, 4, 1)).toBe(false);
  });

  it("handles a chain of 100,000 tasks without running out of stack", () => {
    const edges = Array.from({ length: 99_999 }, (_, i) => edge(i + 2, i + 1)); // 2->1, 3->2, ...
    expect(wouldCreateCycle(edges, 1, 100_000)).toBe(true);
    expect(wouldCreateCycle(edges, 100_000, 1)).toBe(false);
  });

  it("agrees with a brute-force check on random graphs", () => {
    // Brute force: compute everything each task can reach by repeating until nothing changes.
    function reachable(edges: DependencyEdge[], from: number): Set<number> {
      const seen = new Set([from]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const e of edges) {
          if (seen.has(e.taskId) && !seen.has(e.dependsOnTaskId)) {
            seen.add(e.dependsOnTaskId);
            changed = true;
          }
        }
      }
      return seen;
    }

    let seed = 7;
    const random = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);

    for (let round = 0; round < 300; round++) {
      const taskCount = 2 + Math.floor(random() * 8);
      const edges: DependencyEdge[] = [];
      // Only add edges that keep the graph cycle-free, like the real API does.
      for (let i = 0; i < taskCount * 2; i++) {
        const a = 1 + Math.floor(random() * taskCount);
        const b = 1 + Math.floor(random() * taskCount);
        if (a !== b && !reachable(edges, b).has(a)) edges.push(edge(a, b));
      }
      for (let a = 1; a <= taskCount; a++) {
        for (let b = 1; b <= taskCount; b++) {
          expect(wouldCreateCycle(edges, a, b)).toBe(reachable(edges, b).has(a));
        }
      }
    }
  });
});
