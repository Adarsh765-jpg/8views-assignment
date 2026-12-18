// Problem 2, Level 1: one person's free time blocks within working hours.

/** A time range in minutes since midnight. `end` is exclusive: {570, 600} is 9:30–10:00. */
export interface Interval {
  start: number;
  end: number;
}

export const WORK_START = 9 * 60; // 540 = 09:00
export const WORK_END = 18 * 60; // 1080 = 18:00
export const MINUTES_IN_DAY = 24 * 60; // 1440

/**
 * Throws a clear error if any busy time is invalid:
 * not a whole number, outside 0–1440, or start not before end.
 */
export function validateBusyTimes(busyTimes: Interval[]): void {
  for (const { start, end } of busyTimes) {
    if (!Number.isInteger(start) || !Number.isInteger(end)) {
      throw new Error(`Busy times must be whole minutes, got {start: ${start}, end: ${end}}`);
    }
    if (start < 0 || end > MINUTES_IN_DAY) {
      throw new Error(`Busy times must be between 0 and ${MINUTES_IN_DAY}, got {start: ${start}, end: ${end}}`);
    }
    if (start >= end) {
      throw new Error(`Busy time start must be before end, got {start: ${start}, end: ${end}}`);
    }
  }
}

/**
 * Sorts intervals by start and joins any that overlap or touch.
 * Touching counts as joined because end is exclusive: {540, 600} + {600, 660} = {540, 660}.
 * Returns a new array; the input is not changed.
 *
 * Time: O(n log n) for the sort. Extra memory: O(n).
 */
export function mergeIntervals(intervals: Interval[]): Interval[] {
  const sorted = intervals
    .map((interval) => ({ start: interval.start, end: interval.end }))
    .sort((a, b) => a.start - b.start);

  const merged: Interval[] = [];

  for (const interval of sorted) {
    const last = merged[merged.length - 1];

    if (last !== undefined && interval.start <= last.end) {
      last.end = Math.max(last.end, interval.end); // overlaps or touches: extend
    } else {
      merged.push(interval); // a gap before it: start a new block
    }
  }

  return merged;
}

/**
 * Returns the free blocks between WORK_START and WORK_END, in time order.
 *
 * Steps: validate, clip each busy time to working hours, merge, then
 * collect the gaps between the merged busy blocks.
 *
 * Time: O(n log n). Extra memory: O(n).
 */
export function findFreeBlocks(busyTimes: Interval[]): Interval[] {
  validateBusyTimes(busyTimes);

  const busyInWorkHours = clipToWorkHours(busyTimes);
  const mergedBusy = mergeIntervals(busyInWorkHours);

  const freeBlocks: Interval[] = [];
  let freeFrom = WORK_START;

  for (const busy of mergedBusy) {
    if (busy.start > freeFrom) {
      freeBlocks.push({ start: freeFrom, end: busy.start });
    }
    freeFrom = busy.end;
  }

  if (freeFrom < WORK_END) {
    freeBlocks.push({ start: freeFrom, end: WORK_END });
  }

  return freeBlocks;
}

/** Cuts each busy time to fit inside working hours and drops the ones entirely outside. */
function clipToWorkHours(busyTimes: Interval[]): Interval[] {
  const clipped: Interval[] = [];

  for (const busy of busyTimes) {
    const start = Math.max(busy.start, WORK_START);
    const end = Math.min(busy.end, WORK_END);

    if (start < end) {
      clipped.push({ start, end });
    }
  }

  return clipped;
}
