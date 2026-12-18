import { describe, expect, it } from "vitest";
import { Interval, WORK_END, WORK_START } from "./level1";
import { findEarliestSlot } from "./level2";

const alice = [{ start: 600, end: 660 }];
const bob = [
  { start: 540, end: 620 },
  { start: 700, end: 720 },
];

describe("Problem 2 Level 2: findEarliestSlot", () => {
  it("returns the first gap that is long enough", () => {
    // Combined busy: [540,660], [700,720]. Free: [660,700] (40 min), [720,1080].
    expect(findEarliestSlot([alice, bob], 30)).toEqual({ start: 660, end: 690 });
  });

  it("skips a gap that is too short and uses a later one", () => {
    expect(findEarliestSlot([alice, bob], 45)).toEqual({ start: 720, end: 765 });
  });

  it("accepts a gap of exactly the requested length", () => {
    expect(findEarliestSlot([alice, bob], 40)).toEqual({ start: 660, end: 700 });
  });

  it("returns the start of the day when nobody is busy", () => {
    expect(findEarliestSlot([[], []], 60)).toEqual({ start: WORK_START, end: WORK_START + 60 });
  });

  it("works for a single person", () => {
    expect(findEarliestSlot([alice], 60)).toEqual({ start: 540, end: 600 });
  });

  it("allows a meeting that fills the whole working day", () => {
    expect(findEarliestSlot([[]], WORK_END - WORK_START)).toEqual({ start: WORK_START, end: WORK_END });
  });

  it("returns null when the duration is longer than the working day", () => {
    expect(findEarliestSlot([[]], 541)).toBeNull();
  });

  it("returns null when one person is busy all day", () => {
    expect(findEarliestSlot([alice, [{ start: 540, end: 1080 }]], 15)).toBeNull();
  });

  it("returns null when every gap is too short", () => {
    const busy = [
      { start: 540, end: 700 },
      { start: 720, end: 900 },
      { start: 910, end: 1080 },
    ];
    expect(findEarliestSlot([busy], 30)).toBeNull();
  });

  it("rejects an empty list of participants", () => {
    expect(() => findEarliestSlot([], 30)).toThrow("At least one participant");
  });

  it("rejects invalid durations", () => {
    for (const bad of [0, -5, 30.5, NaN, Infinity]) {
      expect(() => findEarliestSlot([alice], bad)).toThrow("Duration must be a whole number");
    }
  });

  it("rejects invalid busy times through Level 1 validation", () => {
    expect(() => findEarliestSlot([alice, [{ start: 700, end: 600 }]], 30)).toThrow("start must be before end");
  });

  it("does not change the input schedules", () => {
    const schedules = [alice, bob];
    const copy = structuredClone(schedules);
    findEarliestSlot(schedules, 30);
    expect(schedules).toEqual(copy);
  });

  it("agrees with a minute-by-minute brute force on random schedules", () => {
    for (let run = 0; run < 1000; run++) {
      const schedules = randomSchedules();
      const duration = 1 + Math.floor(Math.random() * 120);
      expect(findEarliestSlot(schedules, duration)).toEqual(bruteForce(schedules, duration));
    }
  });
});

// Tries every start minute in order and checks that every minute of the meeting is free for everyone.
function bruteForce(schedules: Interval[][], duration: number): Interval | null {
  const allBusy = schedules.flat();
  const isFree = (minute: number) => allBusy.every((busy) => minute < busy.start || minute >= busy.end);

  for (let start = WORK_START; start + duration <= WORK_END; start++) {
    let everyMinuteFree = true;
    for (let minute = start; minute < start + duration; minute++) {
      if (!isFree(minute)) {
        everyMinuteFree = false;
        break;
      }
    }
    if (everyMinuteFree) return { start, end: start + duration };
  }
  return null;
}

function randomSchedules(): Interval[][] {
  const people = 1 + Math.floor(Math.random() * 4);
  const schedules: Interval[][] = [];
  for (let p = 0; p < people; p++) {
    const busy: Interval[] = [];
    const count = Math.floor(Math.random() * 5);
    for (let i = 0; i < count; i++) {
      const start = 480 + Math.floor(Math.random() * 640);
      busy.push({ start, end: Math.min(start + 1 + Math.floor(Math.random() * 120), 1440) });
    }
    schedules.push(busy);
  }
  return schedules;
}
