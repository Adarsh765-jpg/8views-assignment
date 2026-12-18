import { describe, expect, it } from "vitest";
import { findFreeBlocks, Interval, mergeIntervals, WORK_END, WORK_START } from "./level1";

describe("Problem 2 Level 1: mergeIntervals", () => {
  it("returns an empty list for no intervals", () => {
    expect(mergeIntervals([])).toEqual([]);
  });

  it("sorts and merges overlapping intervals", () => {
    expect(mergeIntervals([{ start: 630, end: 700 }, { start: 600, end: 660 }])).toEqual([{ start: 600, end: 700 }]);
  });

  it("merges touching intervals because end is exclusive", () => {
    expect(mergeIntervals([{ start: 540, end: 600 }, { start: 600, end: 660 }])).toEqual([{ start: 540, end: 660 }]);
  });

  it("keeps the outer interval when one is nested inside another", () => {
    expect(mergeIntervals([{ start: 600, end: 900 }, { start: 650, end: 700 }])).toEqual([{ start: 600, end: 900 }]);
  });

  it("does not change the input", () => {
    const input = [{ start: 630, end: 700 }, { start: 600, end: 660 }];
    const copy = structuredClone(input);
    mergeIntervals(input);
    expect(input).toEqual(copy);
  });
});

describe("Problem 2 Level 1: findFreeBlocks", () => {
  it("is free all day with no busy times", () => {
    expect(findFreeBlocks([])).toEqual([{ start: WORK_START, end: WORK_END }]);
  });

  it("matches the worked example", () => {
    const busy = [
      { start: 600, end: 660 },
      { start: 540, end: 570 },
      { start: 630, end: 700 },
      { start: 1050, end: 1200 },
    ];
    expect(findFreeBlocks(busy)).toEqual([
      { start: 570, end: 600 },
      { start: 700, end: 1050 },
    ]);
  });

  it("treats identical busy times as one", () => {
    const busy = [
      { start: 600, end: 660 },
      { start: 600, end: 660 },
    ];
    expect(findFreeBlocks(busy)).toEqual([
      { start: 540, end: 600 },
      { start: 660, end: 1080 },
    ]);
  });

  it("leaves no gap between back-to-back meetings", () => {
    const busy = [
      { start: 600, end: 660 },
      { start: 660, end: 720 },
    ];
    expect(findFreeBlocks(busy)).toEqual([
      { start: 540, end: 600 },
      { start: 720, end: 1080 },
    ]);
  });

  it("clips busy times that run past the start or end of the working day", () => {
    const busy = [
      { start: 480, end: 570 }, // 08:00–09:30
      { start: 1020, end: 1140 }, // 17:00–19:00
    ];
    expect(findFreeBlocks(busy)).toEqual([{ start: 570, end: 1020 }]);
  });

  it("ignores busy times entirely outside working hours", () => {
    const busy = [
      { start: 0, end: 540 }, // ends exactly when work starts
      { start: 1080, end: 1440 }, // starts exactly when work ends
    ];
    expect(findFreeBlocks(busy)).toEqual([{ start: WORK_START, end: WORK_END }]);
  });

  it("returns no free blocks when the whole day is busy", () => {
    expect(findFreeBlocks([{ start: 500, end: 1100 }])).toEqual([]);
    expect(findFreeBlocks([{ start: 540, end: 800 }, { start: 800, end: 1080 }])).toEqual([]);
  });

  it("rejects times that are not whole minutes", () => {
    expect(() => findFreeBlocks([{ start: 600.5, end: 660 }])).toThrow("whole minutes");
    expect(() => findFreeBlocks([{ start: NaN, end: 660 }])).toThrow("whole minutes");
    expect(() => findFreeBlocks([{ start: 600, end: Infinity }])).toThrow("whole minutes");
  });

  it("rejects times outside a single day", () => {
    expect(() => findFreeBlocks([{ start: -10, end: 600 }])).toThrow("between 0 and 1440");
    expect(() => findFreeBlocks([{ start: 1000, end: 1500 }])).toThrow("between 0 and 1440");
  });

  it("rejects a busy time whose start is not before its end", () => {
    expect(() => findFreeBlocks([{ start: 600, end: 600 }])).toThrow("start must be before end");
    expect(() => findFreeBlocks([{ start: 700, end: 600 }])).toThrow("start must be before end");
  });

  it("agrees with a minute-by-minute brute force on random schedules", () => {
    for (let run = 0; run < 1000; run++) {
      const busy = randomBusyTimes();
      expect(findFreeBlocks(busy)).toEqual(bruteForce(busy));
    }
  });
});

// Marks every working minute as busy or free, then reads off the free runs.
function bruteForce(busyTimes: Interval[]): Interval[] {
  const isBusy: boolean[] = [];
  for (let minute = WORK_START; minute < WORK_END; minute++) {
    isBusy[minute] = busyTimes.some((busy) => busy.start <= minute && minute < busy.end);
  }

  const free: Interval[] = [];
  for (let minute = WORK_START; minute < WORK_END; minute++) {
    if (isBusy[minute]) continue;
    const last = free[free.length - 1];
    if (last !== undefined && last.end === minute) last.end = minute + 1;
    else free.push({ start: minute, end: minute + 1 });
  }
  return free;
}

function randomBusyTimes(): Interval[] {
  const count = Math.floor(Math.random() * 8);
  const busy: Interval[] = [];
  for (let i = 0; i < count; i++) {
    const start = Math.floor(Math.random() * 1400);
    const end = start + 1 + Math.floor(Math.random() * 200);
    busy.push({ start, end: Math.min(end, 1440) });
  }
  return busy;
}
