import { describe, expect, it } from "vitest";
import {
  MAX_CHILDREN,
  maxChildren,
  canAddChild,
  childrenOf,
  descendantIds,
  firstFreeSlot,
  hasUniqueSlots,
} from "./tree";
import type { Goal } from "./types";

function g(id: string, parentId: string | null, slot = 0): Goal {
  return {
    id, mapId: "m", parentId, text: id, slot, x: 0, y: 0,
    done: false, notes: "", createdAt: 0, updatedAt: 0,
  };
}

describe("tree/slot logic", () => {
  it("MAX_CHILDREN is 8", () => expect(MAX_CHILDREN).toBe(8));

  it("childrenOf returns direct children sorted by slot", () => {
    const goals = [g("r", null), g("b", "r", 3), g("a", "r", 1), g("x", "a", 0)];
    expect(childrenOf(goals, "r").map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("firstFreeSlot returns lowest unused slot", () => {
    expect(firstFreeSlot([])).toBe(0);
    expect(firstFreeSlot([g("a", "r", 0), g("b", "r", 1), g("c", "r", 3)])).toBe(2);
  });

  it("firstFreeSlot returns null when all 8 are taken", () => {
    const kids = Array.from({ length: 8 }, (_, i) => g(`k${i}`, "r", i));
    expect(firstFreeSlot(kids)).toBeNull();
  });

  it("canAddChild enforces the 8 child cap", () => {
    const kids = Array.from({ length: 8 }, (_, i) => g(`k${i}`, "r", i));
    const goals = [g("r", null), ...kids];
    expect(canAddChild(goals, "r")).toBe(false);
    expect(canAddChild(goals.slice(0, 8), "r")).toBe(true);
  });

  it("canAddChild is unlimited in free-form", () => {
    const kids = Array.from({ length: 20 }, (_, i) => g(`k${i}`, "r", i));
    const goals = [g("r", null), ...kids];
    expect(canAddChild(goals, "r", "freeform")).toBe(true);
    expect(canAddChild(goals, "r", "mandala")).toBe(false);
    expect(canAddChild(goals, "r")).toBe(false);
  });

  it("maxChildren is 8 for mandala and unlimited for free-form", () => {
    expect(maxChildren("mandala")).toBe(8);
    expect(maxChildren("freeform")).toBe(Infinity);
  });

  it("hasUniqueSlots detects duplicates and out-of-range slots", () => {
    expect(hasUniqueSlots([g("a", "r", 0), g("b", "r", 1)])).toBe(true);
    expect(hasUniqueSlots([g("a", "r", 2), g("b", "r", 2)])).toBe(false);
    expect(hasUniqueSlots([g("a", "r", 8)])).toBe(false);
    expect(hasUniqueSlots([g("a", "r", -1)])).toBe(false);
    expect(hasUniqueSlots([g("a", "r", 1.5)])).toBe(false);
  });

  it("descendantIds collects the whole subtree, excluding the root", () => {
    const goals = [
      g("r", null), g("a", "r", 0), g("b", "r", 1),
      g("a1", "a", 0), g("a2", "a", 1), g("a1x", "a1", 0),
    ];
    expect(descendantIds(goals, "r").sort()).toEqual(["a", "a1", "a1x", "a2", "b"]);
    expect(descendantIds(goals, "a").sort()).toEqual(["a1", "a1x", "a2"]);
    expect(descendantIds(goals, "b")).toEqual([]);
  });

  it("descendantIds terminates on cyclic data", () => {
    const goals = [g("a", "b"), g("b", "a")];
    expect(descendantIds(goals, "a").sort()).toEqual(["a", "b"]);
  });
});
