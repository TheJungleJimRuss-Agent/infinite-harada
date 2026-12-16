import { describe, expect, it } from "vitest";
import { clearPins, collapsedRollups, moveSubtree, newChild, newFreeformChild, planDelete, setCollapsed } from "./freeform";
import { computeLayout } from "./layout";
import type { Goal } from "./types";

function goal(id: string, parentId: string | null, extra: Partial<Goal> = {}): Goal {
  return { id, mapId: "m", parentId, text: id, slot: 0, x: 0, y: 0, done: false, notes: "", createdAt: 0, updatedAt: 0, ...extra };
}

describe("newFreeformChild", () => {
  it("has no child limit and places each new child after its siblings", () => {
    let goals = [goal("r", null)];
    for (let i = 0; i < 20; i++) {
      const c = newFreeformChild(goals, "r", "m", `c${i}`, i + 1)!;
      expect(c).not.toBeNull();
      goals = [...goals, c];
    }
    expect(goals.filter((g) => g.parentId === "r")).toHaveLength(20);
    const l = computeLayout(goals, "r");
    // Clockwise from the top: each later child is further around the ring (distinct spots).
    const spots = new Set([...l.values()].map((p) => `${Math.round(p.x)},${Math.round(p.y)}`));
    expect(spots.size).toBe(21);
  });

  it("returns null for a missing parent", () => {
    expect(newFreeformChild([goal("r", null)], "nope", "m", "x", 1)).toBeNull();
  });
});

describe("planDelete", () => {
  const tree = [goal("r", null), goal("a", "r", { done: true }), goal("b", "r"), goal("b1", "b"), goal("b2", "b")];

  it("removes the subtree and re-derives ancestors", () => {
    const plan = planDelete(tree, "b", 5)!;
    expect(plan.ids.sort()).toEqual(["b", "b1", "b2"]);
    // r's only remaining child (a) is done, so r becomes done.
    expect(plan.fixed.map((g) => [g.id, g.done])).toEqual([["r", true]]);
  });

  it("refuses to delete the root or an unknown goal", () => {
    expect(planDelete(tree, "r", 5)).toBeNull();
    expect(planDelete(tree, "zz", 5)).toBeNull();
  });
});

describe("moveSubtree / pins", () => {
  const tree = [
    goal("r", null), goal("a", "r", { slot: 0 }), goal("b", "r", { slot: 1 }),
    goal("a1", "a"), goal("a2", "a", { slot: 1 }), goal("a1x", "a1"),
  ];
  const apply = (goals: Goal[], changed: Goal[]) => goals.map((g) => changed.find((c) => c.id === g.id) ?? g);

  it("moves the dragged goal and its whole subtree by the same offset and pins only the dragged goal", () => {
    const layout = computeLayout(tree, "r");
    const changed = moveSubtree(tree, layout, "a", 50, -30, 9);
    expect(changed.map((g) => g.id).sort()).toEqual(["a", "a1", "a1x", "a2"]);
    for (const g of changed) {
      const p = layout.get(g.id)!;
      expect(g.x).toBeCloseTo(p.x + 50);
      expect(g.y).toBeCloseTo(p.y - 30);
      expect(g.updatedAt).toBe(9);
      expect(!!g.pinned).toBe(g.id === "a");
    }
  });

  it("leaves the layout of the subtree translated and everything else unchanged", () => {
    const layout = computeLayout(tree, "r");
    const after = computeLayout(apply(tree, moveSubtree(tree, layout, "a", 50, -30, 9)), "r");
    for (const id of ["a", "a1", "a2", "a1x"]) {
      expect(after.get(id)!.x).toBeCloseTo(layout.get(id)!.x + 50);
      expect(after.get(id)!.y).toBeCloseTo(layout.get(id)!.y - 30);
    }
    expect(after.get("r")).toEqual(layout.get("r"));
    expect(after.get("b")).toEqual(layout.get("b"));
  });

  it("keeps non-pinned descendants following a pinned ancestor when siblings are added", () => {
    const layout = computeLayout(tree, "r");
    const moved = apply(tree, moveSubtree(tree, layout, "a", 400, 400, 9));
    const grown = [...moved, goal("c", "r", { slot: 2 }), goal("d", "r", { slot: 3 })];
    const l = computeLayout(grown, "r");
    expect(l.get("a")).toEqual({ x: layout.get("a")!.x + 400, y: layout.get("a")!.y + 400 });
    // a1 keeps its distance from a (relative layout is unchanged by the ring growing).
    const rel = (m: ReadonlyMap<string, { x: number; y: number }>) => ({ x: m.get("a1")!.x - m.get("a")!.x, y: m.get("a1")!.y - m.get("a")!.y });
    expect(Math.hypot(rel(l).x, rel(l).y)).toBeGreaterThan(0);
    expect(Math.hypot(rel(l).x, rel(l).y)).toBeLessThan(500);
  });

  it("keeps an already pinned descendant at the same relative spot when its ancestor moves", () => {
    const layout = computeLayout(tree, "r");
    const first = apply(tree, moveSubtree(tree, layout, "a1", 100, 0, 1));
    const l1 = computeLayout(first, "r");
    const second = apply(first, moveSubtree(first, l1, "a", 20, 20, 2));
    const l2 = computeLayout(second, "r");
    expect(second.find((g) => g.id === "a1")!.pinned).toBe(true);
    expect(l2.get("a1")!.x - l2.get("a")!.x).toBeCloseTo(l1.get("a1")!.x - l1.get("a")!.x);
    expect(l2.get("a1")!.y - l2.get("a")!.y).toBeCloseTo(l1.get("a1")!.y - l1.get("a")!.y);
  });

  it("shifts stored positions of hidden descendants of a collapsed goal too", () => {
    const goals = [goal("r", null), goal("a", "r", { collapsed: true }), goal("a1", "a", { x: 5, y: 6 })];
    const changed = moveSubtree(goals, computeLayout(goals, "r"), "a", 10, 10, 1);
    expect(changed.find((g) => g.id === "a1")).toMatchObject({ x: 15, y: 16 });
  });

  it("returns nothing for an unknown id", () => {
    expect(moveSubtree(tree, computeLayout(tree, "r"), "zz", 1, 1, 1)).toEqual([]);
  });

  it("clearPins unpins only the pinned goals (Re-layout and Unpin)", () => {
    const pinned = tree.map((g) => (g.id === "a" || g.id === "b" ? { ...g, pinned: true } : g));
    expect(clearPins(pinned, 7).map((g) => g.id).sort()).toEqual(["a", "b"]);
    expect(clearPins(pinned, 7).every((g) => g.pinned === false && g.updatedAt === 7)).toBe(true);
    expect(clearPins(pinned, 7, "a").map((g) => g.id)).toEqual(["a"]);
    expect(clearPins(tree, 7)).toEqual([]);
    const after = computeLayout(apply(pinned, clearPins(pinned, 7)), "r");
    expect(after).toEqual(computeLayout(tree, "r"));
  });
});

describe("collapse", () => {
  const tree = [
    goal("r", null), goal("a", "r"), goal("a1", "a", { done: true }), goal("a2", "a", { done: true }),
    goal("a21", "a2"), goal("b", "r"),
  ];
  const apply = (goals: Goal[], changed: Goal[]) => goals.map((g) => changed.find((c) => c.id === g.id) ?? g);

  it("setCollapsed changes only goals that have children and are not already in that state", () => {
    expect(setCollapsed(tree, "a", true, 5)).toEqual([expect.objectContaining({ id: "a", collapsed: true, updatedAt: 5 })]);
    expect(setCollapsed(tree, "b", true, 5)).toEqual([]); // leaf
    expect(setCollapsed(tree, "zz", true, 5)).toEqual([]);
    const c = apply(tree, setCollapsed(tree, "a", true, 5));
    expect(setCollapsed(c, "a", true, 6)).toEqual([]);
    expect(setCollapsed(c, "a", false, 6)).toEqual([expect.objectContaining({ id: "a", collapsed: false })]);
  });

  it("collapsedRollups counts ALL descendants of collapsed goals only", () => {
    const c = apply(tree, setCollapsed(tree, "a", true, 5));
    const r = collapsedRollups(c);
    expect([...r.keys()]).toEqual(["a"]);
    expect(r.get("a")).toEqual({ done: 2, total: 3 });
  });

  it("hides then restores the layout exactly, and pinned positions survive", () => {
    const pinned = apply(tree, [{ ...tree[1], pinned: true, x: 400, y: 300 }]);
    const open = computeLayout(pinned, "r");
    const closed = apply(pinned, setCollapsed(pinned, "a", true, 1));
    const lc = computeLayout(closed, "r");
    expect([...lc.keys()].sort()).toEqual(["a", "b", "r"]);
    expect(lc.get("a")).toEqual({ x: 400, y: 300 });
    const reopened = apply(closed, setCollapsed(closed, "a", false, 2));
    expect(computeLayout(reopened, "r")).toEqual(open);
  });
});


describe("newChild", () => {
  const map = (mode: "mandala" | "freeform") => ({ id: "m", title: "t", mode, rootGoalId: "r", createdAt: 1, updatedAt: 1 });
  it("fills the first free Mandala slot with the text and refuses a full or missing parent", () => {
    let goals = [goal("r", null)];
    const c = newChild(map("mandala"), goals, "r", "Run", "c0", 5)!;
    expect(c).toMatchObject({ id: "c0", parentId: "r", text: "Run", slot: 0, done: false, createdAt: 5 });
    for (let i = 0; i < 8; i++) goals = [...goals, newChild(map("mandala"), goals, "r", "x", `k${i}`, 1)!];
    expect(newChild(map("mandala"), goals, "r", "x", "z", 1)).toBeNull();
    expect(newChild(map("mandala"), goals, "nope", "x", "z", 1)).toBeNull();
  });
  it("adds Free-form children without a limit", () => {
    let goals = [goal("r", null)];
    for (let i = 0; i < 12; i++) goals = [...goals, newChild(map("freeform"), goals, "r", "x", `k${i}`, 1)!];
    expect(goals).toHaveLength(13);
  });
});
