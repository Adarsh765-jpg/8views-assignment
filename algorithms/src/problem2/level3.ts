// Problem 2, Level 3: if no slot fits everyone, find the slot the most people can attend.

import { findFreeBlocks, Interval, WORK_END, WORK_START } from "./level1";
import { findEarliestSlot } from "./level2";

export interface BestSlot {
  start: number;
  end: number;
  availableCount: number; // people free for the WHOLE meeting
  totalPeople: number;
}

/**
 * Returns the earliest meeting of `durationMinutes` that the most people can
 * attend in full, or null if nobody can attend any slot.
 *
 * 1. If a slot fits everyone, Level 2 finds it and we return it.
 * 2. Otherwise we count, for every possible start minute, how many people are
 *    free for the whole meeting (using a difference array), and pick the
 *    highest count. Ties go to the earliest start.
 *
 * Time: O(P + N log N) for the free blocks, plus O(F + W) for the counting,
 * where P = people, N = busy times, F = free blocks, and W = the 1,081 minute
 * slots 0..1080 that the arrays cover (a constant). Memory: O(N + W).
 */
export function findBestSlot(schedules: Interval[][], durationMinutes: number): BestSlot | null {
  const totalPeople = schedules.length;

  // Also validates the input (participants, duration, busy times).
  const slotForEveryone = findEarliestSlot(schedules, durationMinutes);
  if (slotForEveryone !== null) {
    return { ...slotForEveryone, availableCount: totalPeople, totalPeople };
  }

  const peopleFreeForStart = countPeopleFreeForEachStart(schedules, durationMinutes);

  let bestStart = -1;
  let bestCount = 0;
  for (let start = WORK_START; start + durationMinutes <= WORK_END; start++) {
    if (peopleFreeForStart[start] > bestCount) {
      // strictly greater, so on a tie the earlier start is kept
      bestCount = peopleFreeForStart[start];
      bestStart = start;
    }
  }

  if (bestCount === 0) {
    return null;
  }

  return { start: bestStart, end: bestStart + durationMinutes, availableCount: bestCount, totalPeople };
}

/**
 * Returns an array where index = start minute and value = how many people are
 * free for the whole meeting if it starts then.
 *
 * A free block [s, e) allows any start from s to e - duration. Instead of
 * adding 1 to every minute in that range, a difference array adds +1 at the
 * first start and -1 just after the last start. A running total then turns
 * those marks into the real counts in one pass.
 */
function countPeopleFreeForEachStart(schedules: Interval[][], durationMinutes: number): number[] {
  const changes: number[] = new Array(WORK_END + 2).fill(0);

  for (const busyTimes of schedules) {
    for (const free of findFreeBlocks(busyTimes)) {
      const firstStart = free.start;
      const lastStart = free.end - durationMinutes;

      if (lastStart >= firstStart) {
        changes[firstStart] += 1;
        changes[lastStart + 1] -= 1;
      }
    }
  }

  const counts: number[] = new Array(WORK_END + 1).fill(0);
  let runningTotal = 0;
  for (let minute = 0; minute <= WORK_END; minute++) {
    runningTotal += changes[minute];
    counts[minute] = runningTotal;
  }

  return counts;
}
