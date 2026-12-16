import { describe, expect, it } from "vitest";
import type { DailySnapshot } from "./daily";
import { goalStatRows, heatLevel, heatmapWeeks, percent } from "./statsView";
import type { Goal, Map } from "./types";

const goal = (id: string, parentId: string | null, text = id): Goal => ({
  id, mapId: "m", parentId, text, slot: 0, x: 0, y: 0, done: false, notes: "", createdAt: Date.UTC(2020, 0, 1), updatedAt: 1,
});
const map: Map = { id: "m", title: "Life", mode: "mandala", rootGoalId: "r", createdAt: 1, updatedAt: 1 };
const all = [0, 1, 2, 3, 4, 5, 6];
const today = "2026-12-16"; // Wednesday
const snap = (checks: string[]): DailySnapshot => ({
  goals: [goal("r", null, "Morning"), goal("a", "r"), goal("n", "r", "Nested")],
  schedule: [{ goalId: "r", from: "2026-12-01", weekdays: all }, { goalId: "n", from: "2026-12-01", weekdays: all }],
  checks: checks.map((date) => ({ goalId: "a", date })),
  removed: [],
});

describe("heatLevel", () => {
  it("maps values to levels", () => {
    expect([null, 0, 0.1, 0.5, 0.75, 1].map(heatLevel)).toEqual([null, 0, 1, 2, 3, 4]);
  });
});

describe("heatmapWeeks", () => {
  const weeks = heatmapWeeks(snap(["2026-12-15"]), today);
  it("is 53 columns of 7 days, Sunday first, ending in today's week", () => {
    expect(weeks).toHaveLength(53);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[52][0].date).toBe("2026-12-13");
    expect(weeks[52][3].date).toBe(today);
    expect(weeks[0][0].date).toBe("2025-12-14");
  });
  it("marks future days neutral and shades past days", () => {
    expect(weeks[52][4]).toMatchObject({ date: "2026-12-17", future: true, value: null, level: null });
    expect(weeks[52][2]).toMatchObject({ date: "2026-12-15", value: 0.5, level: 2 });
    expect(weeks[52][1]).toMatchObject({ date: "2026-12-14", level: 0 }); // due, nothing checked
    expect(weeks[0][0]).toMatchObject({ level: null }); // before any Schedule: nothing due
    expect(weeks[52][3].level).toBe(0); // today due, nothing checked
  });
});

describe("goalStatRows", () => {
  it("lists top-level and nested Daily goals with map title, streak and rate", () => {
    const rows = goalStatRows(snap([]), [map], today);
    expect(rows.map((r) => [r.name, r.mapTitle])).toEqual([["Morning", "Life"], ["Nested", "Life"]]);
    expect(rows[0].streak).toEqual({ current: 0, best: 0 });
    expect(percent(rows[0].rate)).toBe("0%");
  });
  it("keeps rate but has no Streak for a Date-scheduled goal", () => {
    const sn = snap([]);
    sn.schedule = [{ goalId: "r", from: "2026-12-01", weekdays: [], dates: ["2026-12-10", today] }, { goalId: "n", from: "2026-12-01", weekdays: all }];
    sn.checks = [{ goalId: "a", date: "2026-12-10" }, { goalId: "n", date: "2026-12-10" }];
    const rows = goalStatRows(sn, [map], today);
    expect(rows[0].streak).toBeNull();
    expect(rows[0].rate).toEqual({ complete: 1, required: 1, rate: 1 });
    expect(rows[1].streak).not.toBeNull();
  });
  it("shows a dash when nothing was required yet", () => {
    expect(percent({ complete: 0, required: 0, rate: null })).toBe("–");
  });
});
