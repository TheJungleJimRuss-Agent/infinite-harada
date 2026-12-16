import { describe, expect, it } from "vitest";
import type { DailySnapshot } from "./daily";
import { calendarState, lockReason, monthGrid, monthOf, shiftMonth } from "./monthGrid";
import type { Goal } from "./types";

const goal = (id: string, parentId: string | null): Goal => ({ id, mapId: "m", parentId, text: id, slot: 0, x: 0, y: 0, done: false, notes: "", createdAt: new Date(2026, 0, 1).getTime(), updatedAt: 1 });
const snap: DailySnapshot = {
  goals: [goal("r", null), goal("a", "r")],
  schedule: [{ goalId: "r", from: "2026-11-01", weekdays: [1] }],
  checks: [{ goalId: "a", date: "2026-11-02" }],
  removed: [],
};

describe("monthGrid", () => {
  it("pads to whole Sunday-first weeks", () => {
    const g = monthGrid("2026-11"); // 1 Nov 2026 is a Sunday
    expect(g[0][0]).toBe("2026-11-01");
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g.flat().filter(Boolean)).toHaveLength(30);
    expect(g[g.length - 1].at(-1)).toBeNull();
    expect(monthGrid("2026-12")[0].slice(0, 3)).toEqual([null, null, "2026-12-01"]);
  });
  it("shifts across year ends", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(monthOf("2026-11-05")).toBe("2026-11");
  });
});

describe("calendarState and lockReason", () => {
  const today = "2026-11-10";
  it("classifies days", () => {
    expect(calendarState(snap, "r", "2026-11-02", today)).toBe("complete");
    expect(calendarState(snap, "r", "2026-11-09", today)).toBe("missed");
    expect(calendarState(snap, "r", "2026-11-03", today)).toBe("notdue");
    expect(calendarState(snap, "r", "2026-11-17", today)).toBe("future");
    expect(calendarState(snap, "r", "2026-10-26", today)).toBe("notdue");
  });
  it("locks future, not-due and unrequired days", () => {
    expect(lockReason(snap, "r", "2026-11-09", today)).toBeNull();
    expect(lockReason(snap, "r", "2026-11-17", today)).toMatch(/Future/);
    expect(lockReason(snap, "r", "2026-11-03", today)).toMatch(/Not due/);
  });
});
