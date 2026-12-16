import { describe, expect, it } from "vitest";
import { dayMarker, entriesOn } from "./calendarView";
import type { DailySnapshot } from "./daily";
import type { Goal, ScheduleChange } from "./types";

const goal = (id: string, parentId: string | null, extra: Partial<Goal> = {}): Goal => ({
  id, mapId: "m", parentId, text: id, slot: 0, x: 0, y: 0, done: false, notes: "",
  createdAt: new Date(2026, 0, 1).getTime(), updatedAt: 1, ...extra,
});
const TODAY = "2026-12-10";
const on = (goalId: string, dates: string[], from = "2026-01-01"): ScheduleChange => ({ goalId, from, weekdays: [], dates });
const snap = (goals: Goal[], schedule: ScheduleChange[] = [], checks: DailySnapshot["checks"] = []): DailySnapshot =>
  ({ goals, schedule, checks, removed: [] });

describe("entriesOn", () => {
  it("lists due-date Goals with done and overdue state", () => {
    const s = snap([goal("a", null, { dueDate: "2026-12-05" }), goal("b", null, { dueDate: "2026-12-05", done: true }), goal("c", null, { dueDate: "2026-12-20" })]);
    expect(entriesOn(s, "2026-12-05", TODAY).map((e) => [e.kind, e.goal.id, e.kind === "due" && e.done, e.kind === "due" && e.overdue]))
      .toEqual([["due", "a", false, true], ["due", "b", true, false]]);
    expect(entriesOn(s, "2026-12-20", TODAY)).toMatchObject([{ goal: { id: "c" }, overdue: false }]);
  });

  it("lists Date-scheduled Goals with status and Checklist progress; weekday Daily goals never appear", () => {
    const s = snap(
      [goal("p", null), goal("k1", "p"), goal("k2", "p"), goal("w", null)],
      [on("p", ["2026-12-03", "2026-12-10", "2026-12-24"]), { goalId: "w", from: "2026-01-01", weekdays: [0, 1, 2, 3, 4, 5, 6] }],
      [{ goalId: "k1", date: "2026-12-03" }, { goalId: "k1", date: "2026-12-10" }, { goalId: "k2", date: "2026-12-10" }],
    );
    expect(entriesOn(s, "2026-12-03", TODAY)).toMatchObject([{ kind: "scheduled", goal: { id: "p" }, status: "missed", progress: { checked: 1, total: 2 } }]);
    expect(entriesOn(s, "2026-12-10", TODAY)).toMatchObject([{ status: "complete", progress: { checked: 2, total: 2 } }]);
    expect(entriesOn(s, "2026-12-24", TODAY)).toMatchObject([{ status: "none", progress: { checked: 0, total: 2 } }]);
    expect(entriesOn(s, "2026-12-04", TODAY)).toEqual([]);
  });

  it("omits Goals nested inside a Daily goal that day, and keeps a missed date missed", () => {
    const s = snap(
      [goal("p", null), goal("k", "p", { dueDate: "2026-12-03" })],
      [{ goalId: "p", from: "2026-01-01", weekdays: [0, 1, 2, 3, 4, 5, 6] }],
    );
    expect(entriesOn(s, "2026-12-03", TODAY)).toEqual([]);
    const d = snap([goal("x", null)], [on("x", ["2026-12-01"])]);
    expect(entriesOn(d, "2026-12-01", TODAY)[0]).toMatchObject({ status: "missed" });
    expect(entriesOn(d, "2026-12-11", TODAY)).toEqual([]);
  });
});

describe("dayMarker", () => {
  const s = snap(
    [goal("a", null, { dueDate: "2026-12-05" }), goal("b", null, { dueDate: "2026-12-20" }), goal("x", null), goal("y", null, { dueDate: "2026-12-10", done: true })],
    [on("x", ["2026-12-01", "2026-12-10"])],
    [{ goalId: "x", date: "2026-12-10" }],
  );
  it("is null for an empty day", () => expect(dayMarker(s, "2026-12-02", TODAY)).toBeNull());
  it("flags overdue, missed, open and done days", () => {
    expect(dayMarker(s, "2026-12-05", TODAY)).toEqual({ count: 1, state: "overdue" });
    expect(dayMarker(s, "2026-12-01", TODAY)).toEqual({ count: 1, state: "overdue" }); // missed
    expect(dayMarker(s, "2026-12-20", TODAY)).toEqual({ count: 1, state: "open" });
    expect(dayMarker(s, "2026-12-10", TODAY)).toEqual({ count: 2, state: "done" });
  });
});
