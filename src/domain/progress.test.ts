import { describe, expect, it } from "vitest";
import { progressOf, recomputeFrom, statusOf, toggleDone } from "./progress";
import type { Goal } from "./types";

function g(id: string, parentId: string | null, slot = 0, done = false): Goal {
  return { id, mapId: "m", parentId, text: id, slot, x: 0, y: 0, done, notes: "", createdAt: 0, updatedAt: 0 };
}
/** Apply changed goals onto the list, as the UI does. */
function apply(goals: Goal[], changed: Goal[]): Goal[] {
  const by = new Map(changed.map((c) => [c.id, c]));
  return goals.map((x) => by.get(x.id) ?? x);
}
const doneIds = (goals: Goal[]) => goals.filter((x) => x.done).map((x) => x.id).sort();

describe("progressOf", () => {
  it("is null when the goal has no children", () => {
    expect(progressOf([g("r", null)], "r")).toBeNull();
  });
  it("counts done direct children only", () => {
    const goals = [g("r", null), g("a", "r", 0, true), g("b", "r", 1), g("c", "r", 2, true), g("a1", "a", 0, true)];
    expect(progressOf(goals, "r")).toEqual({ done: 2, total: 3, ratio: 2 / 3 });
  });
});

describe("statusOf", () => {
  it("none for a childless undone goal, done for a done goal, progress for a partial parent", () => {
    const goals = [g("r", null), g("a", "r", 0, true), g("b", "r", 1), g("x", "b", 0), g("y", "b", 1)];
    expect(statusOf(goals, "x")).toEqual({ kind: "none" });
    expect(statusOf(goals, "a")).toEqual({ kind: "done" });
    expect(statusOf(goals, "r")).toEqual({ kind: "progress", done: 1, total: 2, ratio: 0.5 });
  });
});

describe("toggleDone", () => {
  it("toggles a leaf and returns only changed goals", () => {
    const goals = [g("r", null), g("a", "r", 0), g("b", "r", 1)];
    const changed = toggleDone(goals, "a", 5);
    expect(changed.map((c) => c.id)).toEqual(["a"]);
    expect(changed[0]).toMatchObject({ done: true, updatedAt: 5 });
    const again = toggleDone(apply(goals, changed), "a", 6);
    expect(again[0].done).toBe(false);
  });

  it("marks a parent done when its last direct child becomes done", () => {
    let goals = [g("r", null), g("a", "r", 0), g("b", "r", 1)];
    goals = apply(goals, toggleDone(goals, "a", 1));
    expect(doneIds(goals)).toEqual(["a"]);
    goals = apply(goals, toggleDone(goals, "b", 2));
    expect(doneIds(goals)).toEqual(["a", "b", "r"]);
  });

  it("clears ancestors when a leaf is unchecked", () => {
    let goals = [g("r", null), g("a", "r", 0, true), g("b", "r", 1, true)];
    goals[0].done = true;
    goals = apply(goals, toggleDone(goals, "b", 1));
    expect(doneIds(goals)).toEqual(["a"]);
  });

  it("recomputes up through multiple ancestors", () => {
    // r -> a -> a1 ; r -> b (done)
    let goals = [g("r", null), g("a", "r", 0), g("a1", "a", 0), g("b", "r", 1, true)];
    goals = apply(goals, toggleDone(goals, "a1", 1));
    expect(doneIds(goals)).toEqual(["a", "a1", "b", "r"]);
    goals = apply(goals, toggleDone(goals, "a1", 2));
    expect(doneIds(goals)).toEqual(["b"]);
  });

  it("toggling an undone parent completes its whole subtree", () => {
    let goals = [g("r", null), g("a", "r", 0), g("a1", "a", 0), g("a2", "a", 1), g("b", "r", 1)];
    goals = apply(goals, toggleDone(goals, "a", 1));
    expect(doneIds(goals)).toEqual(["a", "a1", "a2"]);
  });

  it("toggling a done parent clears its whole subtree and ancestors", () => {
    let goals = [g("r", null, 0, true), g("a", "r", 0, true), g("a1", "a", 0, true), g("a2", "a", 1, true)];
    goals = apply(goals, toggleDone(goals, "a", 1));
    expect(doneIds(goals)).toEqual([]);
  });

  it("completing the only parent child completes the root", () => {
    let goals = [g("r", null), g("a", "r", 0), g("a1", "a", 0)];
    goals = apply(goals, toggleDone(goals, "a", 1));
    expect(doneIds(goals)).toEqual(["a", "a1", "r"]);
  });

  it("partially done parent toggles to fully done", () => {
    let goals = [g("a", null), g("a1", "a", 0, true), g("a2", "a", 1)];
    goals = apply(goals, toggleDone(goals, "a", 1));
    expect(doneIds(goals)).toEqual(["a", "a1", "a2"]);
  });

  it("returns nothing for an unknown id", () => {
    expect(toggleDone([g("r", null)], "zzz", 1)).toEqual([]);
  });
});

describe("recomputeFrom", () => {
  it("un-dones a done parent that gained an undone child", () => {
    const goals = [g("r", null, 0, true), g("a", "r", 0, true), g("n", "r", 1)];
    const changed = recomputeFrom(goals, "r", 9);
    expect(changed.map((c) => c.id)).toEqual(["r"]);
    expect(changed[0].done).toBe(false);
  });
});
