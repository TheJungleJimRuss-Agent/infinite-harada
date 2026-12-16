import { describe, expect, it } from "vitest";
import {
  addDays, formatSchedule, isDaily, isScheduledOn, msUntilNextMidnight, normalizeWeekdays,
  routineStreak, toggleCheck, weekdayOf, ALL_WEEKDAYS,
} from "./routines";
import type { Routine, RoutineCheck } from "./types";

const r = (weekdays: number[]): Routine => ({ id: "r1", goalId: "g", text: "x", weekdays, createdAt: 0, updatedAt: 0 });
const checks = (...dates: string[]): RoutineCheck[] => dates.map((date) => ({ routineId: "r1", date }));

// 2026-12-14 is a Monday.
describe("dates", () => {
  it("weekdayOf and addDays use local calendar days", () => {
    expect(weekdayOf("2026-12-14")).toBe(1);
    expect(weekdayOf("2026-12-13")).toBe(0);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
  it("msUntilNextMidnight rolls over at local midnight with an injectable now", () => {
    expect(msUntilNextMidnight(new Date(2026, 11, 14, 23, 59, 0))).toBe(60_000);
    expect(msUntilNextMidnight(new Date(2026, 11, 14, 0, 0, 0))).toBe(24 * 3600_000);
  });
});

describe("isScheduledOn", () => {
  it("daily runs on all 7 weekdays", () => {
    for (let i = 0; i < 7; i++) expect(isScheduledOn(r(ALL_WEEKDAYS), addDays("2026-12-13", i))).toBe(true);
    expect(isDaily(r(ALL_WEEKDAYS))).toBe(true);
  });
  it("chosen weekdays only", () => {
    const mwf = r([1, 3, 5]);
    expect(isDaily(mwf)).toBe(false);
    expect(isScheduledOn(mwf, "2026-12-14")).toBe(true); // Mon
    expect(isScheduledOn(mwf, "2026-12-15")).toBe(false); // Tue
    expect(isScheduledOn(mwf, new Date(2026, 11, 16))).toBe(true); // Wed
    expect(isScheduledOn(mwf, "2026-12-20")).toBe(false); // Sun
  });
  it("an empty schedule never runs", () => {
    expect(isScheduledOn(r([]), "2026-12-14")).toBe(false);
  });
});

describe("normalizeWeekdays and formatSchedule", () => {
  it("dedupes, sorts and drops invalid", () => {
    expect(normalizeWeekdays([5, 1, 1, 9, -1, 3.5])).toEqual([1, 5]);
  });
  it("labels", () => {
    expect(formatSchedule(r(ALL_WEEKDAYS))).toBe("Daily");
    expect(formatSchedule(r([1, 3]))).toBe("Mon, Wed");
  });
});

describe("routineStreak", () => {
  it("is 0 with no checks", () => {
    expect(routineStreak(r(ALL_WEEKDAYS), [], "2026-12-14")).toBe(0);
  });
  it("counts consecutive daily checks including today", () => {
    expect(routineStreak(r(ALL_WEEKDAYS), checks("2026-12-12", "2026-12-13", "2026-12-14"), "2026-12-14")).toBe(3);
  });
  it("today unchecked does not break a streak through yesterday", () => {
    expect(routineStreak(r(ALL_WEEKDAYS), checks("2026-12-12", "2026-12-13"), "2026-12-14")).toBe(2);
  });
  it("a missed scheduled day before today breaks it", () => {
    expect(routineStreak(r(ALL_WEEKDAYS), checks("2026-12-11", "2026-12-13", "2026-12-14"), "2026-12-14")).toBe(2);
    expect(routineStreak(r(ALL_WEEKDAYS), checks("2026-12-12", "2026-12-14"), "2026-12-14")).toBe(1);
  });
  it("is 0 when yesterday was missed and today is unchecked", () => {
    expect(routineStreak(r(ALL_WEEKDAYS), checks("2026-12-10"), "2026-12-14")).toBe(0);
  });
  it("unscheduled days are skipped, not breaks", () => {
    // Mon/Wed/Fri. Today Fri 12-18, checked Mon 14, Wed 16, Fri 18.
    expect(routineStreak(r([1, 3, 5]), checks("2026-12-14", "2026-12-16", "2026-12-18"), "2026-12-18")).toBe(3);
    // Today is Thu (unscheduled): streak runs through Wed.
    expect(routineStreak(r([1, 3, 5]), checks("2026-12-14", "2026-12-16"), "2026-12-17")).toBe(2);
    // Missing Wed breaks it.
    expect(routineStreak(r([1, 3, 5]), checks("2026-12-14", "2026-12-18"), "2026-12-18")).toBe(1);
  });
  it("a check on an unscheduled day neither counts nor breaks", () => {
    expect(routineStreak(r([1, 3, 5]), checks("2026-12-14", "2026-12-15", "2026-12-16"), "2026-12-16")).toBe(2);
  });
  it("midnight rollover: the same checks give the same streak on the next day until it is missed", () => {
    const c = checks("2026-12-13", "2026-12-14");
    expect(routineStreak(r(ALL_WEEKDAYS), c, "2026-12-14")).toBe(2);
    expect(routineStreak(r(ALL_WEEKDAYS), c, "2026-12-15")).toBe(2); // new day, unchecked yet
    expect(routineStreak(r(ALL_WEEKDAYS), c, "2026-12-16")).toBe(0); // Tue missed
  });
  it("ignores checks of other routines and future dates", () => {
    const c: RoutineCheck[] = [{ routineId: "other", date: "2026-12-14" }, ...checks("2026-12-20")];
    expect(routineStreak(r(ALL_WEEKDAYS), c, "2026-12-14")).toBe(0);
  });
  it("terminates for an empty schedule", () => {
    expect(routineStreak(r([]), checks("2026-12-14"), "2026-12-14")).toBe(0);
  });
});

describe("toggleCheck", () => {
  it("adds then removes", () => {
    const a = toggleCheck([], "r1", "2026-12-14");
    expect(a.action).toBe("add");
    expect(a.checks).toEqual(checks("2026-12-14"));
    const b = toggleCheck(a.checks, "r1", "2026-12-14");
    expect(b.action).toBe("remove");
    expect(b.checks).toEqual([]);
  });
  it("only touches the given routine and date", () => {
    const start: RoutineCheck[] = [{ routineId: "r2", date: "2026-12-14" }, ...checks("2026-12-13")];
    const out = toggleCheck(start, "r1", "2026-12-14");
    expect(out.checks).toHaveLength(3);
  });
});
