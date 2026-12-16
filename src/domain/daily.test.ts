import { describe, expect, it } from "vitest";
import {
  breakdown, canEditCheck, checklist, completionRate, dayProgress, dayStatus, heatmapValue,
  isDailyNow, isDue, isItemChecked, overallDayStatus, overallStreaks, scheduleAt, streaks,
  type DailySnapshot,
} from "./daily";
import { addDays, parseDateKey } from "./dates";
import type { DailyCheck, Goal, RemovedItem, ScheduleChange } from "./types";

// 2026-12-14 is a Monday.
const MON = "2026-12-14";
const goal = (id: string, parentId: string | null, created = "2026-12-01", text = id): Goal => ({
  id, mapId: "m", parentId, text, slot: 0, x: 0, y: 0, done: false, notes: "",
  createdAt: parseDateKey(created).getTime() + 12 * 3600_000, updatedAt: 0,
});
const on = (goalId: string, from = "2026-12-01", weekdays: number[] | null = [0, 1, 2, 3, 4, 5, 6]): ScheduleChange => ({ goalId, from, weekdays });
const chk = (goalId: string, ...dates: string[]): DailyCheck[] => dates.map((date) => ({ goalId, date }));
const snap = (p: Partial<DailySnapshot>): DailySnapshot => ({ goals: [], schedule: [], checks: [], removed: [], ...p });
const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

describe("schedule", () => {
  it("defaults to every day and respects chosen weekdays", () => {
    const s = snap({ goals: [goal("d", null)], schedule: [on("d")] });
    expect(isDue(s, "d", "2026-12-15")).toBe(true);
    const w = snap({ goals: [goal("d", null)], schedule: [on("d", "2026-12-01", [1, 3, 5])] });
    expect(isDue(w, "d", MON)).toBe(true);
    expect(isDue(w, "d", "2026-12-15")).toBe(false);
  });
  it("is not due before its first entry or with an empty weekday list", () => {
    const s = snap({ schedule: [on("d", "2026-12-10"), on("e", "2026-12-01", [])] });
    expect(isDue(s, "d", "2026-12-09")).toBe(false);
    expect(isDue(s, "e", MON)).toBe(false);
  });
  it("latest entry on or before the date wins; same-date entries keep the last", () => {
    const s = snap({ schedule: [on("d", "2026-12-01", [1]), on("d", "2026-12-10", [2]), on("d", "2026-12-10", [3])] });
    expect(scheduleAt(s.schedule, "d", "2026-12-05")?.weekdays).toEqual([1]);
    expect(scheduleAt(s.schedule, "d", "2026-12-12")?.weekdays).toEqual([3]);
  });
  it("a schedule change does not rewrite the past", () => {
    const s = snap({
      goals: [goal("d", null)], schedule: [on("d", "2026-12-01", [1]), on("d", MON, [2])],
    });
    expect(isDue(s, "d", "2026-12-07")).toBe(true); // earlier Monday, old schedule
    expect(isDue(s, "d", "2026-12-21")).toBe(false); // later Monday, new schedule
  });
  it("turning off stops tracking, turning on continues history", () => {
    const s = snap({
      goals: [goal("d", null)],
      schedule: [on("d", "2026-12-01"), on("d", "2026-12-05", null), on("d", "2026-12-09")],
      checks: chk("d", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-09", "2026-12-10"),
    });
    expect(isDailyNow(s.schedule, "d")).toBe(true);
    expect(isDailyNow([on("d"), on("d", "2026-12-05", null)], "d")).toBe(false);
    expect(isDue(s, "d", "2026-12-06")).toBe(false);
    expect(dayStatus(s, "d", "2026-12-06", "2026-12-10")).toBe("none");
    expect(streaks(s, "d", "2026-12-10")).toEqual({ current: 6, best: 6 });
  });
});

describe("checklist", () => {
  it("lists children that existed that date; a child added today counts from today", () => {
    const s = snap({
      goals: [goal("d", null), goal("a", "d"), goal("b", "d", MON)], schedule: [on("d")],
    });
    expect(checklist(s, "d", "2026-12-13").map((i) => i.id)).toEqual(["a"]);
    expect(checklist(s, "d", MON).map((i) => i.id)).toEqual(["a", "b"]);
  });
  it("a childless Daily goal is its own single item", () => {
    const s = snap({ goals: [goal("d", null, "2026-12-01", "Run")], schedule: [on("d")] });
    expect(checklist(s, "d", MON)).toEqual([{ id: "d", text: "Run", kind: "self", removed: false }]);
  });
  it("is empty when the goal is not due", () => {
    const s = snap({ goals: [goal("d", null), goal("a", "d")], schedule: [on("d", "2026-12-01", [1])] });
    expect(checklist(s, "d", "2026-12-15")).toEqual([]);
  });
  it("a deleted child stays required through the day before removal", () => {
    const removed: RemovedItem[] = [{ goalId: "x", parentId: "d", text: "Gone", createdDate: "2026-12-01", removedDate: "2026-12-12" }];
    const s = snap({ goals: [goal("d", null), goal("a", "d")], schedule: [on("d")], removed });
    expect(checklist(s, "d", "2026-12-11").map((i) => [i.id, i.removed])).toEqual([["a", false], ["x", true]]);
    expect(checklist(s, "d", "2026-12-12").map((i) => i.id)).toEqual(["a"]);
  });
  it("nested Daily goals appear when due and drop out when not due", () => {
    const s = snap({
      goals: [goal("d", null), goal("n", "d"), goal("n1", "n"), goal("a", "d")],
      schedule: [on("d"), on("n", "2026-12-01", [1])],
    });
    expect(checklist(s, "d", MON).map((i) => [i.id, i.kind])).toEqual([["n", "nested"], ["a", "goal"]]);
    expect(checklist(s, "d", "2026-12-15").map((i) => i.id)).toEqual(["a"]);
  });
  it("children that are all not-due nested goals leave no requirement that day", () => {
    const s = snap({
      goals: [goal("d", null), goal("n", "d"), goal("n1", "n")],
      schedule: [on("d"), on("n", "2026-12-01", [1])],
    });
    expect(checklist(s, "d", "2026-12-15")).toEqual([]);
    expect(dayStatus(s, "d", "2026-12-15", "2026-12-20")).toBe("none");
    expect(dayStatus(s, "d", MON, "2026-12-20")).toBe("missed");
  });
});

describe("day status and nested derivation", () => {
  const base = {
    goals: [goal("d", null), goal("n", "d"), goal("n1", "n"), goal("n2", "n"), goal("a", "d")],
    schedule: [on("d"), on("n")],
  };
  it("a nested goal is checked only when its own checklist is complete", () => {
    const s = snap({ ...base, checks: chk("n1", MON) });
    expect(isItemChecked(s, { id: "n", text: "n", kind: "nested", removed: false }, MON)).toBe(false);
    const s2 = snap({ ...base, checks: [...chk("n1", MON), ...chk("n2", MON)] });
    expect(isItemChecked(s2, { id: "n", text: "n", kind: "nested", removed: false }, MON)).toBe(true);
    expect(dayProgress(s2, "d", MON)).toEqual({ checked: 1, total: 2 });
  });
  it("complete needs every item; past incomplete is missed; today incomplete is pending", () => {
    const s = snap({ ...base, checks: [...chk("n1", MON), ...chk("n2", MON), ...chk("a", MON)] });
    expect(dayStatus(s, "d", MON, MON)).toBe("complete");
    const part = snap({ ...base, checks: chk("a", MON) });
    expect(dayStatus(part, "d", MON, MON)).toBe("pending");
    expect(dayStatus(part, "d", MON, "2026-12-15")).toBe("missed");
  });
});

describe("streaks", () => {
  const s = (checks: DailyCheck[]) => snap({ goals: [goal("d", null)], schedule: [on("d", "2026-12-01")], checks });
  it("an unfinished today does not break the streak", () => {
    const c = chk("d", "2026-12-12", "2026-12-13");
    expect(streaks(s(c), "d", MON)).toEqual({ current: 2, best: 2 });
    expect(streaks(s([...c, ...chk("d", MON)]), "d", MON)).toEqual({ current: 3, best: 3 });
  });
  it("a missed past day breaks current but best remembers", () => {
    const c = chk("d", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-05");
    expect(streaks(s(c), "d", "2026-12-07")).toEqual({ current: 0, best: 3 });
    expect(streaks(s(c), "d", "2026-12-05")).toEqual({ current: 1, best: 3 });
  });
  it("skips days it was not due", () => {
    const w = snap({
      goals: [goal("d", null)], schedule: [on("d", "2026-12-01", [1, 3, 5])],
      checks: chk("d", "2026-12-09", "2026-12-11", "2026-12-14"), // Wed, Fri, Mon
    });
    expect(streaks(w, "d", "2026-12-15")).toEqual({ current: 3, best: 3 });
  });
  it("is zero with no history", () => {
    expect(streaks(snap({ goals: [goal("d", null)], schedule: [] }), "d", MON)).toEqual({ current: 0, best: 0 });
  });
});

describe("rates and heatmap", () => {
  const s = snap({
    goals: [goal("d", null)], schedule: [on("d", "2026-12-01")],
    checks: chk("d", ...range("2026-12-01", 10)), // Dec 1-10 done, 11-13 missed
  });
  it("counts requirement days only; today counts only once complete", () => {
    const r7 = completionRate(s, "d", 7, "2026-12-13");
    expect(r7).toEqual({ complete: 4, required: 6, rate: 4 / 6 }); // Dec 13 is an unfinished today
    const all = completionRate(s, "d", "all", "2026-12-13");
    expect(all).toEqual({ complete: 10, required: 12, rate: 10 / 12 });
    const todayOpen = completionRate(s, "d", "all", "2026-12-11");
    expect(todayOpen.required).toBe(10); // Dec 11 unfinished, excluded
    const done = snap({ ...s, checks: [...s.checks, ...chk("d", "2026-12-11")] });
    expect(completionRate(done, "d", "all", "2026-12-11")).toEqual({ complete: 11, required: 11, rate: 1 });
  });
  it("30 day window is clipped to history and rate is null with no requirement", () => {
    expect(completionRate(s, "d", 30, "2026-12-10")).toEqual({ complete: 10, required: 10, rate: 1 });
    expect(completionRate(snap({}), "d", 7, MON).rate).toBeNull();
  });
  it("heatmap is checked/required across top-level goals, neutral when nothing is due", () => {
    const h = snap({
      goals: [goal("a", null), goal("a1", "a"), goal("a2", "a"), goal("b", null)],
      schedule: [on("a"), on("b", "2026-12-01", [2])],
      checks: chk("a1", MON),
    });
    expect(heatmapValue(h, MON, "2026-12-20")).toBe(0.5);
    expect(heatmapValue(h, "2026-12-15", "2026-12-20")).toBe(0); // Tue: a (0/2) + b (0/1)
    expect(heatmapValue(h, "2026-11-20", "2026-12-20")).toBeNull();
    expect(heatmapValue(h, "2026-12-25", "2026-12-20")).toBeNull(); // future
  });
});

describe("overall streak", () => {
  it("needs every top-level Daily goal due that day complete; skips days with none due", () => {
    const s = snap({
      goals: [goal("a", null), goal("b", null)],
      schedule: [on("a"), on("b", "2026-12-01", [1])], // b Mondays only
      checks: [...chk("a", "2026-12-12", "2026-12-13", MON), ...chk("b", MON)],
    });
    expect(overallDayStatus(s, MON, MON)).toBe("complete");
    expect(overallStreaks(s, MON)).toEqual({ current: 3, best: 3 });
    const missB = snap({ ...s, checks: chk("a", "2026-12-12", "2026-12-13", MON) });
    expect(overallStreaks(missB, "2026-12-15").current).toBe(0);
    expect(overallDayStatus(missB, MON, "2026-12-15")).toBe("missed");
  });
  it("nested Daily goals do not count separately at top level", () => {
    const s = snap({
      goals: [goal("d", null), goal("n", "d"), goal("n1", "n")],
      schedule: [on("d"), on("n")], checks: chk("n1", MON),
    });
    expect(overallDayStatus(s, MON, "2026-12-15")).toBe("complete");
  });
  it("is zero with no Daily goals", () => {
    expect(overallStreaks(snap({}), MON)).toEqual({ current: 0, best: 0 });
  });
});

describe("past-day edits", () => {
  const s = snap({
    goals: [goal("d", null), goal("a", "d"), goal("n", "d"), goal("n1", "n")],
    schedule: [on("d", "2026-12-01", [1]), on("n", "2026-12-01", [1])],
  });
  it("allows required items on due past days and today, never future or not-due days", () => {
    expect(canEditCheck(s, "d", "a", "2026-12-07", MON)).toBe(true);
    expect(canEditCheck(s, "d", "a", MON, MON)).toBe(true);
    expect(canEditCheck(s, "d", "a", "2026-12-21", MON)).toBe(false); // future
    expect(canEditCheck(s, "d", "a", "2026-12-08", MON)).toBe(false); // Tuesday not due
    expect(canEditCheck(s, "d", "zzz", MON, MON)).toBe(false); // not an item
    expect(canEditCheck(s, "d", "n", MON, MON)).toBe(false); // derived
    expect(canEditCheck(s, "n", "n1", MON, MON)).toBe(true); // nested goal's own item
  });
});

describe("breakdown", () => {
  it("reports misses per item including removed ones; today unchecked is not a miss", () => {
    const removed: RemovedItem[] = [{ goalId: "x", parentId: "d", text: "Old", createdDate: "2026-12-01", removedDate: "2026-12-04" }];
    const s = snap({
      goals: [goal("d", null), goal("a", "d", "2026-12-01", "Read")], schedule: [on("d", "2026-12-01")], removed,
      checks: [...chk("a", "2026-12-01", "2026-12-02", "2026-12-04"), ...chk("x", "2026-12-01")],
    });
    // today = Dec 5: a required Dec 1-4 (5 unchecked, excluded), x required Dec 1-3.
    expect(breakdown(s, "d", "2026-12-05")).toEqual([
      { id: "a", text: "Read", removed: false, required: 4, checked: 3, missed: 1 },
      { id: "x", text: "Old", removed: true, required: 3, checked: 1, missed: 2 },
    ]);
  });
});
