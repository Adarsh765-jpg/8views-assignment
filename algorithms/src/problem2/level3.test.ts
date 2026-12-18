import { describe, expect, it } from "vitest";
import { Interval, WORK_END, WORK_START } from "./level1";
import { findEarliestSlot } from "./level2";
import { BestSlot, findBestSlot } from "./level3";

const ALL_DAY: Interval[] = [{ start: WORK_START, end: WORK_END }];

describe("Problem 2 Level 3: findBestSlot", () => {
  it("returns the Level 2 slot with everyone counted when a slot fits everyone", () => {
    const schedules = [[{ start: 600, end: 660 }], [{ start: 540, end: 620 }]];
    expect(findBestSlot(schedules, 30)).toEqual({ start: 660, end: 690, availableCount: 2, totalPeople: 2 });
  });

  it("matches the worked example when no slot fits everyone", () => {
    const a = [{ start: 600, end: 700 }]; // free [540,600] and [700,1080]
    const b: Interval[] = []; // free all day
    const c = ALL_DAY; // never free
    expect(findBestSlot([a, b, c], 60)).toEqual({ start: 540, end: 600, availableCount: 2, totalPeople: 3 });
  });

  it("does not count someone who is free at the start but not for the whole meeting", () => {
    const a = [{ start: 570, end: 1080 }]; // free only [540,570]: 30 minutes
    const b = [{ start: 540, end: 600 }]; // free from 600
    const c = ALL_DAY;
    // At 540, A is free but only for 30 of the 60 minutes, so A must not count.
    // Best is B alone from 600.
    expect(findBestSlot([a, b, c], 60)).toEqual({ start: 600, end: 660, availableCount: 1, totalPeople: 3 });
  });

  it("picks the earliest start when counts are tied", () => {
    const a = [{ start: 600, end: 1080 }]; // free [540,600]
    const b = [{ start: 540, end: 1000 }]; // free [1000,1080]
    // Each slot only fits one person; the earliest (540, A) wins.
    expect(findBestSlot([a, b], 60)).toEqual({ start: 540, end: 600, availableCount: 1, totalPeople: 2 });
  });

  it("returns null when nobody can attend any slot", () => {
    expect(findBestSlot([ALL_DAY, ALL_DAY], 30)).toBeNull();
    expect(findBestSlot([[{ start: 600, end: 660 }]], 541)).toBeNull();
  });

  it("validates input through Level 2", () => {
    expect(() => findBestSlot([], 30)).toThrow("At least one participant");
    expect(() => findBestSlot([ALL_DAY], 0)).toThrow("Duration must be a whole number");
  });

  it("agrees with a brute force on random schedules", () => {
    for (let run = 0; run < 500; run++) {
      const schedules = randomSchedules(1 + Math.floor(Math.random() * 6), Math.floor(Math.random() * 6));
      const duration = 1 + Math.floor(Math.random() * 120);
      expect(findBestSlot(schedules, duration)).toEqual(bruteForce(schedules, duration));
    }
  });

  it("handles 500 people with 30 busy times each quickly", () => {
    const schedules = randomSchedules(500, 30);

    const levelTwoStart = performance.now();
    findEarliestSlot(schedules, 30);
    const levelTwoMs = performance.now() - levelTwoStart;

    const levelThreeStart = performance.now();
    const result = findBestSlot(schedules, 30);
    const levelThreeMs = performance.now() - levelThreeStart;

    console.log(
      `500 people x 30 busy times: findEarliestSlot ${levelTwoMs.toFixed(1)} ms, findBestSlot ${levelThreeMs.toFixed(1)} ms`,
    );
    expect(result).toEqual(bruteForce(schedules, 30));
    expect(levelThreeMs).toBeLessThan(500);
  });
});

// For every possible start, counts people free for every minute of the meeting.
function bruteForce(schedules: Interval[][], duration: number): BestSlot | null {
  let best: BestSlot | null = null;

  for (let start = WORK_START; start + duration <= WORK_END; start++) {
    let count = 0;
    for (const busyTimes of schedules) {
      const freeWholeMeeting = busyTimes.every((busy) => busy.end <= start || busy.start >= start + duration);
      if (freeWholeMeeting) count++;
    }
    if (count > 0 && (best === null || count > best.availableCount)) {
      best = { start, end: start + duration, availableCount: count, totalPeople: schedules.length };
    }
  }

  return best;
}

function randomSchedules(people: number, busyPerPerson: number): Interval[][] {
  const schedules: Interval[][] = [];
  for (let p = 0; p < people; p++) {
    const busy: Interval[] = [];
    for (let i = 0; i < busyPerPerson; i++) {
      const start = 480 + Math.floor(Math.random() * 640);
      busy.push({ start, end: Math.min(start + 15 + Math.floor(Math.random() * 46), 1440) });
    }
    schedules.push(busy);
  }
  return schedules;
}
