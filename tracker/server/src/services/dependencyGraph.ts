// Cycle detection for task dependencies. Pure function: no database, easy to test.

export interface DependencyEdge {
  taskId: number; // this task...
  dependsOnTaskId: number; // ...waits for this one
}

/**
 * Would adding "taskId depends on newPrerequisiteId" create a cycle?
 *
 * It would exactly when the new prerequisite already depends on taskId,
 * directly or through other tasks: then taskId would end up waiting for itself.
 * So we walk from newPrerequisiteId through what it depends on (depth-first
 * search) and see whether we reach taskId.
 *
 * Example: B depends on A, C depends on B. Adding "A depends on C":
 *   start at C -> C waits for B -> B waits for A = taskId, so it is a cycle.
 *
 * Cost: O(V + E) for the client's tasks and dependencies; each task is visited at most once.
 */
export function wouldCreateCycle(edges: DependencyEdge[], taskId: number, newPrerequisiteId: number): boolean {
  if (taskId === newPrerequisiteId) {
    return true;
  }

  // For each task, the list of tasks it waits for.
  const prerequisitesOf = new Map<number, number[]>();
  for (const edge of edges) {
    const list = prerequisitesOf.get(edge.taskId) ?? [];
    list.push(edge.dependsOnTaskId);
    prerequisitesOf.set(edge.taskId, list);
  }

  // Depth-first search with our own stack (no recursion, so a very long chain
  // cannot overflow the call stack).
  const visited = new Set<number>();
  const stack = [newPrerequisiteId];
  while (stack.length > 0) {
    const current = stack.pop() as number;
    if (current === taskId) {
      return true;
    }
    if (visited.has(current)) {
      continue;
    }
    visited.add(current);
    for (const next of prerequisitesOf.get(current) ?? []) {
      stack.push(next);
    }
  }
  return false;
}
