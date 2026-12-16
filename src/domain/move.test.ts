import { describe, expect, it } from "vitest";
import { moveGoal, validDropSlots } from "./move";
import { hasUniqueSlots, childrenOf } from "./tree";
import type { Goal } from "./types";

function g(id: string, parentId: string | null, slot = 0): Goal {
  return {
    id, mapId: "m", parentId, text: id, slot, x: 0, y: 0,
    done: false, notes: "", createdAt: 1, updatedAt: 1,
  };
}

const goals = [
  g("r", null), g("a", "r", 0), g("b", "r", 3), g("c", "r", 5),
  g("a1", "a", 0), g("a2", "a", 1), g("z", "b", 0),
];

describe("moveGoal", () => {
  it("swaps two goals' slots in the same parent and returns only those two", () => {
    const out = moveGoal(goals, "a", "r", 3, 99);
    expect(out.map((x) => [x.id, x.slot]).sort()).toEqual([["a", 3], ["b", 0]]);
    expect(out.every((x) => x.updatedAt === 99)).toBe(true);
  });

  it("moves into an empty slot, changing only that goal", () => {
    const out = moveGoal(goals, "a", "r", 7, 99);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: "a", slot: 7, parentId: "r", updatedAt: 99 });
  });

  it("subtree travels: children keep parentId and slots, are not returned", () => {
    const out = moveGoal(goals, "a", "r", 7, 99);
    expect(out.map((x) => x.id)).not.toContain("a1");
    const after = goals.map((x) => out.find((o) => o.id === x.id) ?? x);
    expect(childrenOf(after, "a").map((x) => x.id)).toEqual(["a1", "a2"]);
  });

  it("keeps slots unique after swap and move", () => {
    for (const slot of [3, 7, 5]) {
      const out = moveGoal(goals, "a", "r", slot, 2);
      const after = goals.map((x) => out.find((o) => o.id === x.id) ?? x);
      expect(hasUniqueSlots(childrenOf(after, "r"))).toBe(true);
    }
  });

  it("does not mutate its input", () => {
    const copy = JSON.parse(JSON.stringify(goals));
    moveGoal(goals, "a", "r", 3, 5);
    expect(goals).toEqual(copy);
  });

  it("is a no-op for the same slot", () => expect(moveGoal(goals, "a", "r", 0, 9)).toEqual([]));
  it("rejects a different parent", () => expect(moveGoal(goals, "a", "b", 1, 9)).toEqual([]));
  it("rejects the root", () => expect(moveGoal(goals, "r", "r", 1, 9)).toEqual([]));
  it("rejects unknown goal", () => expect(moveGoal(goals, "nope", "r", 1, 9)).toEqual([]));
  it("rejects invalid slots", () => {
    for (const s of [-1, 8, 1.5, NaN]) expect(moveGoal(goals, "a", "r", s, 9)).toEqual([]);
  });
});

describe("validDropSlots", () => {
  it("lists the other ring slots of the same parent", () => {
    expect(validDropSlots(goals, "a")).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("is empty for the root", () => expect(validDropSlots(goals, "r")).toEqual([]));
});
