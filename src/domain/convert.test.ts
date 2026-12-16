import { describe, expect, it } from "vitest";
import { toFreeForm, toMandala } from "./convert";
import { computeLayout } from "./layout";
import { SLOT_INDEX } from "../ui/viewMath";
import type { Goal, Map } from "./types";

/** Mandala ring slots in clockwise order from the top. */
const RING = [1, 2, 4, 7, 6, 5, 3, 0];

const map = (mode: Map["mode"]): Map => ({ id: "m", title: "T", mode, rootGoalId: "r", createdAt: 1, updatedAt: 1 });
const goal = (id: string, parentId: string | null, slot: number, extra: Partial<Goal> = {}): Goal => ({
  id, mapId: "m", parentId, text: id, slot, x: 0, y: 0, done: false, notes: "", createdAt: 1, updatedAt: 1, ...extra,
});
/** Angle (radians, clockwise from the top) of `id` around `parent` in a layout. */
const angle = (l: globalThis.Map<string, { x: number; y: number }>, parent: string, id: string) => {
  const p = l.get(parent)!, c = l.get(id)!;
  return (Math.atan2(c.x - p.x, -(c.y - p.y)) + 2 * Math.PI) % (2 * Math.PI);
};
/** Mandala ring slot -> grid column/row: the on-screen direction of each slot. */
const dir = (slot: number) => { const i = SLOT_INDEX[slot]; return [(i % 3) - 1, Math.floor(i / 3) - 1]; };

/** All goals after applying a conversion's changed goals. */
const merge = (goals: Goal[], r: { goals: Goal[] }) => new globalThis.Map(goals.map((g) => [g.id, r.goals.find((x) => x.id === g.id) ?? g]));

describe("toFreeForm", () => {
  const goals = [goal("r", null, 0), ...Array.from({ length: 8 }, (_, s) => goal(`c${s}`, "r", s, { done: s === 2 })), goal("g", "c3", 5, { text: "deep" })];

  it("switches Mode, clears pinned/collapsed and keeps text, done and parentage", () => {
    const r = toFreeForm(map("mandala"), goals, 99);
    expect(r.map).toMatchObject({ mode: "freeform", updatedAt: 99 });
    const all = new globalThis.Map(goals.map((g) => [g.id, g]));
    for (const g of r.goals) {
      const o = all.get(g.id)!;
      expect(g).toMatchObject({ text: o.text, done: o.done, parentId: o.parentId, pinned: false, collapsed: false, x: o.x, y: o.y });
    }
  });

  it("discards Slot meaning: siblings get 0..n-1 in clockwise order from the top", () => {
    const r = toFreeForm(map("mandala"), goals, 99);
    const slotOf = (id: string) => (r.goals.find((g) => g.id === id) ?? goals.find((g) => g.id === id)!).slot;
    // ring slot 1 is top, then 2 (top-right), 4 (right), 7, 6, 5, 3, 0
    expect([1, 2, 4, 7, 6, 5, 3, 0].map((s) => slotOf(`c${s}`))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(slotOf("g")).toBe(0);
  });

  it("keeps the map from jumping: Layout places children in the same clockwise order as the ring looked", () => {
    const r = toFreeForm(map("mandala"), goals, 99);
    const merged = goals.map((g) => r.goals.find((x) => x.id === g.id) ?? g);
    const l = computeLayout(merged, "r");
    const order = [...Array(8).keys()].sort((a, b) => angle(l, "r", `c${a}`) - angle(l, "r", `c${b}`));
    expect(order).toEqual([1, 2, 4, 7, 6, 5, 3, 0]);
    // and the first one (top of the ring) sits at the top of the Layout
    expect(l.get("c1")!.y).toBeLessThan(0);
    expect(Math.abs(l.get("c1")!.x)).toBeLessThan(1e-6);
    // sanity: slot 1 really is the top cell of the Mandala grid
    expect(dir(1)).toEqual([0, -1]);
  });

  it("returns the exact prior state for Undo and only lists changed goals", () => {
    const r = toFreeForm(map("mandala"), goals, 99);
    expect(r.prior.map).toEqual(map("mandala"));
    expect(r.prior.goals.map((g) => g.id)).toEqual(r.goals.map((g) => g.id));
    for (const p of r.prior.goals) expect(p).toEqual(goals.find((g) => g.id === p.id));
    expect(r.goals.some((g) => g.id === "r")).toBe(false);
  });
});

describe("toMandala", () => {
  const ff = (extra: Goal[] = []) => [goal("r", null, 0, { pinned: true, collapsed: true, x: 9, y: 9 }), ...extra];

  it("refuses when a Goal has more than 8 children, listing offenders with counts", () => {
    const kids = Array.from({ length: 9 }, (_, i) => goal(`c${i}`, "r", i));
    const more = Array.from({ length: 10 }, (_, i) => goal(`d${i}`, "c0", i));
    const r = toMandala(map("freeform"), ff([...kids, ...more]), 5);
    expect(r).toEqual({ ok: false, offenders: [{ id: "r", text: "r", count: 9 }, { id: "c0", text: "c0", count: 10 }] });
  });

  it("accepts exactly 8 children", () => {
    const kids = Array.from({ length: 8 }, (_, i) => goal(`c${i}`, "r", i));
    expect(toMandala(map("freeform"), ff(kids), 5).ok).toBe(true);
  });

  it("assigns Slots 0..n-1 by clockwise angle from the top, from the Layout", () => {
    // stored slot order is the reverse of the angular order
    const kids = [goal("a", "r", 2), goal("b", "r", 1), goal("c", "r", 0)];
    const goals = ff(kids);
    const l = computeLayout(goals.map((g) => ({ ...g, collapsed: false })), "r");
    const byAngle = ["a", "b", "c"].sort((x, y) => angle(l, "r", x) - angle(l, "r", y));
    const r = toMandala(map("freeform"), goals, 5);
    if (!r.ok) throw new Error("refused");
    expect(r.map.mode).toBe("mandala");
    byAngle.forEach((id, i) => expect(merge(goals, r).get(id)!.slot).toBe(RING[i]));
  });

  it("honors pinned positions when ordering and sees through Collapse", () => {
    const kids = [goal("a", "r", 0), goal("b", "r", 1, { pinned: true, x: -500, y: 0 }), goal("k", "b", 0, { text: "hidden" })];
    const goals = ff(kids).map((g) => (g.id === "b" ? { ...g, collapsed: true } : g));
    const r = toMandala(map("freeform"), goals, 5);
    if (!r.ok) throw new Error("refused");
    const out = merge(goals, r);
    expect(out.get("k")!.slot).toBe(RING[0]);
    // b is pinned far to the left (angle ~270deg), a is at the top: a first
    expect(out.get("a")!.slot).toBe(RING[0]);
    expect(out.get("b")!.slot).toBe(RING[1]);
  });

  it("resets Mandala x/y and clears pinned/collapsed", () => {
    const r = toMandala(map("freeform"), ff([goal("a", "r", 0, { pinned: true, collapsed: true, x: 4, y: 5 })]), 5);
    if (!r.ok) throw new Error("refused");
    for (const g of r.goals) expect(g).toMatchObject({ x: 0, y: 0, pinned: false, collapsed: false });
    expect(r.goals.map((g) => g.id).sort()).toEqual(["a", "r"]);
  });

  it("returns the exact prior state for Undo", () => {
    const goals = ff([goal("a", "r", 3, { pinned: true, x: 7, y: 8 })]);
    const r = toMandala(map("freeform"), goals, 5);
    if (!r.ok) throw new Error("refused");
    expect(r.prior.map).toEqual(map("freeform"));
    expect(r.prior.goals).toEqual(r.goals.map((g) => goals.find((o) => o.id === g.id)));
  });
});

describe("round trip", () => {
  it("Mandala -> Free-form -> Mandala keeps text, done and parentage", () => {
    const goals = [goal("r", null, 0, { done: false }), goal("a", "r", 6, { done: true, text: "alpha" }), goal("b", "r", 0, { text: "beta" }), goal("c", "a", 3, { text: "gamma" })];
    const f = toFreeForm(map("mandala"), goals, 1);
    const mid = goals.map((g) => f.goals.find((x) => x.id === g.id) ?? g);
    const m = toMandala(f.map, mid, 2);
    if (!m.ok) throw new Error("refused");
    for (const g of goals) {
      const o = m.goals.find((x) => x.id === g.id) ?? mid.find((x) => x.id === g.id)!;
      expect({ t: o.text, d: o.done, p: o.parentId }).toEqual({ t: g.text, d: g.done, p: g.parentId });
      expect(o.slot).toBeGreaterThanOrEqual(0);
      expect(o.slot).toBeLessThan(8);
    }
  });
});
