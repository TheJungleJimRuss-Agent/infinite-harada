import { describe, expect, it } from "vitest";
import { CARD_H, CARD_W, cardSize, computeLayout, depthScale, goalDepths, layoutBounds } from "./layout";
import type { Goal } from "./types";

function goal(id: string, parentId: string | null, extra: Partial<Goal> = {}): Goal {
  return { id, mapId: "m", parentId, text: id, slot: 0, x: 0, y: 0, done: false, notes: "", createdAt: 0, updatedAt: 0, ...extra };
}

/** Deterministic pseudo-random tree with uneven fan-out. */
function randomTree(n: number, seed = 1): Goal[] {
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const goals = [goal("g0", null)];
  for (let i = 1; i < n; i++) {
    // Biased toward recent goals for depth, sometimes a hub for wide fan-out.
    const pick = rnd() < 0.3 ? Math.floor(rnd() * Math.min(i, 4)) : Math.floor(rnd() * i);
    goals.push(goal(`g${i}`, `g${pick}`));
  }
  return goals;
}

type P = { x: number; y: number };
/** True when two cards (each at its own depth size) overlap. */
function overlaps(a: P, da: number, b: P, db: number) {
  const A = cardSize(da), B = cardSize(db);
  return Math.abs(a.x - b.x) < (A.w + B.w) / 2 && Math.abs(a.y - b.y) < (A.h + B.h) / 2;
}
function expectNoOverlap(goals: Goal[], rootId: string, l: Map<string, P>) {
  const depths = goalDepths(goals, rootId);
  const ids = [...l.keys()];
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++)
      if (overlaps(l.get(ids[i])!, depths.get(ids[i])!, l.get(ids[j])!, depths.get(ids[j])!)) throw new Error(`${ids[i]} overlaps ${ids[j]}`);
}

describe("depth scale", () => {
  it("scales by 75% per depth and floors at 25%", () => {
    expect([0, 1, 2, 3, 4, 9].map(depthScale)).toEqual([1, 0.75, 0.5625, 0.421875, 0.31640625, 0.25]);
    expect(cardSize(0)).toEqual({ w: CARD_W, h: CARD_H });
    expect(cardSize(1)).toEqual({ w: CARD_W * 0.75, h: CARD_H * 0.75 });
    expect(cardSize(7).h).toBeCloseTo(CARD_H * 0.25);
  });
  it("goalDepths counts parent links from the root", () => {
    const d = goalDepths([goal("r", null), goal("a", "r"), goal("b", "a"), goal("c", "b")], "r");
    expect([...d.entries()]).toEqual([["r", 0], ["a", 1], ["b", 2], ["c", 3]]);
  });
  it("bounds use each card's own size", () => {
    const l = new Map([["r", { x: 0, y: 0 }], ["a", { x: 500, y: 0 }]]);
    const b = layoutBounds(l, new Map([["r", 0], ["a", 1]]));
    expect(b.minX).toBe(-CARD_W / 2);
    expect(b.maxX).toBe(500 + (CARD_W * 0.75) / 2);
  });
  it("packs deep levels closer than fixed-size cards would (ring spacing shrinks)", () => {
    const goals = [goal("r", null), goal("a", "r"), goal("b", "a"), goal("c", "b"), goal("d", "c")];
    const l = computeLayout(goals, "r");
    const r = (id: string) => Math.hypot(l.get(id)!.x, l.get(id)!.y);
    expect(r("b") - r("a")).toBeLessThan(r("a") - r("r"));
    expect(r("d") - r("c")).toBeLessThan(r("b") - r("a") + 1e-9);
  });
});

describe("computeLayout", () => {
  it("puts a lone root at the center", () => {
    const l = computeLayout([goal("r", null)], "r");
    expect(l.get("r")).toEqual({ x: 0, y: 0 });
  });

  it("places children around the root without overlap and with the root centered", () => {
    const goals = [goal("r", null), goal("a", "r"), goal("b", "r"), goal("c", "r")];
    const l = computeLayout(goals, "r");
    expect(l.get("r")).toEqual({ x: 0, y: 0 });
    expect(l.size).toBe(4);
    expectNoOverlap(goals, "r", l);
  });

  it("fans the first child upward (clockwise from the top)", () => {
    const l = computeLayout([goal("r", null), goal("a", "r")], "r");
    expect(l.get("a")!.y).toBeLessThan(0);
  });

  it("is deterministic regardless of input order", () => {
    const goals = randomTree(80);
    const a = computeLayout(goals, "g0");
    const b = computeLayout([...goals].reverse(), "g0");
    expect([...b.entries()].sort()).toEqual([...a.entries()].sort());
  });

  it("gives bigger subtrees more room: their children stay farther apart than a lone leaf's span", () => {
    const goals = [goal("r", null), goal("big", "r", { slot: 0 }), goal("leaf", "r", { slot: 1 })];
    for (let i = 0; i < 6; i++) goals.push(goal(`k${i}`, "big"));
    const l = computeLayout(goals, "r");
    const angle = (id: string) => Math.atan2(l.get(id)!.x, -l.get(id)!.y);
    // "big" has 6 of 7 leaves, so its sector is 6/7 of the circle: leaf sits ~ at the far end.
    expect(Math.abs(angle("leaf") - angle("big"))).toBeGreaterThan(Math.PI / 2);
  });

  it.each([10, 50, 120, 200])("never overlaps cards for %i goals", (n) => {
    for (const seed of [1, 2, 3]) {
      const goals = randomTree(n, seed);
      const l = computeLayout(goals, "g0");
      expect(l.size).toBe(n);
      expectNoOverlap(goals, "g0", l);
    }
  });

  it("handles a very wide fan-out without overlap", () => {
    const goals = [goal("r", null), ...Array.from({ length: 60 }, (_, i) => goal(`c${i}`, "r", { slot: i }))];
    expectNoOverlap(goals, "r", computeLayout(goals, "r"));
  });

  it("never overlaps in a deep chain with side branches (past the 15% floor)", () => {
    const goals = [goal("r", null)];
    for (let i = 1; i <= 12; i++) { goals.push(goal(`n${i}`, i === 1 ? "r" : `n${i - 1}`)); goals.push(goal(`s${i}`, i === 1 ? "r" : `n${i - 1}`)); }
    expectNoOverlap(goals, "r", computeLayout(goals, "r"));
  });

  it("excludes descendants of collapsed goals but keeps the collapsed goal", () => {
    const goals = [goal("r", null), goal("a", "r", { collapsed: true }), goal("a1", "a"), goal("a2", "a1"), goal("b", "r")];
    const l = computeLayout(goals, "r");
    expect([...l.keys()].sort()).toEqual(["a", "b", "r"]);
  });

  it("keeps a pinned goal where it is stored and lays its descendants out around it", () => {
    const goals = [goal("r", null), goal("a", "r", { pinned: true, x: 900, y: 700 }), goal("a1", "a")];
    const l = computeLayout(goals, "r");
    expect(l.get("a")).toEqual({ x: 900, y: 700 });
    expect(Math.hypot(l.get("a1")!.x - 900, l.get("a1")!.y - 700)).toBeLessThan(500);
  });

  it("lays out 1,000 goals quickly", () => {
    const goals = randomTree(1000, 7);
    const t0 = performance.now();
    const l = computeLayout(goals, "g0");
    const ms = performance.now() - t0;
    expect(l.size).toBe(1000);
    expect(ms).toBeLessThan(250);
  });
});
