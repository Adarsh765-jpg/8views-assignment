// Problem 2, Level 2: earliest slot of at least `durationMinutes` when everyone is free.

import { findFreeBlocks, Interval } from "./level1";

/**
 * Returns the earliest meeting of exactly `durationMinutes` when every person
 * is free, or null if there is no such slot.
 *
 * `schedules` has one list of busy times per person.
 *
 * Idea: a minute is unusable if ANYONE is busy, so we pour everyone's busy
 * times into one list and treat it as a single combined schedule. Level 1
 * then validates, clips, sorts and merges it and gives us the free blocks.
 *
 * Time: O(P + N log N), where P is the number of people (each list is visited,
 * even an empty one) and N is the total number of busy times. Memory: O(N).
 */
export function findEarliestSlot(schedules: Interval[][], durationMinutes: number): Interval | null {
  if (schedules.length === 0) {
    throw new Error("At least one participant is required");
  }
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1) {
    throw new Error(`Duration must be a whole number of minutes, at least 1, got ${durationMinutes}`);
  }

  const everyonesBusyTimes = schedules.flat();
  const freeBlocks = findFreeBlocks(everyonesBusyTimes);

  for (const free of freeBlocks) {
    if (free.end - free.start >= durationMinutes) {
      return { start: free.start, end: free.start + durationMinutes };
    }
  }

  return null;
}
