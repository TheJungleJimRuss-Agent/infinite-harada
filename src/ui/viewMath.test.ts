import { describe, expect, it } from "vitest";
import {
  COLLAPSE_PX, EXPAND_PX, MAX_ROOT_PX, MIN_ROOT_PX, SLOT_INDEX, TEXT_PX, WORLD,
  computeVisible, fitView, hitTest, panBy, pinchView, zoomAt, type ChildLookup, type View,
} from "./viewMath";

const VP = { w: 375, h: 700 };
const none: ChildLookup = () => undefined;
/** An infinite, fully populated tree: every goal has all 8 children. */
const full: ChildLookup = (parent, slot) => `${parent}.${slot}`;

const toWorld = (v: View, px: number, py: number) => ({ x: (px - v.x) / v.s, y: (py - v.y) / v.s });

describe("slot layout", () => {
  it("maps slots 0-7 to the ring cells, never the centre (4)", () => {
    expect([...SLOT_INDEX].sort()).toEqual([0, 1, 2, 3, 5, 6, 7, 8]);
  });
});

describe("fitView", () => {
  it("centres the root grid inside the viewport", () => {
    const v = fitView(VP);
    const size = WORLD * v.s;
    expect(size).toBeLessThanOrEqual(VP.w);
    expect(v.x + size / 2).toBeCloseTo(VP.w / 2);
    expect(v.y + size / 2).toBeCloseTo(VP.h / 2);
  });
});

describe("zoomAt", () => {
  it("keeps the world point under the cursor fixed", () => {
    const v = fitView(VP);
    const before = toWorld(v, 120, 340);
    const z = zoomAt(v, 120, 340, 7.3);
    const after = toWorld(z, 120, 340);
    expect(z.s).toBeCloseTo(v.s * 7.3);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });

  it("clamps to the min and max root size", () => {
    const v = fitView(VP);
    expect(zoomAt(v, 0, 0, 1e-9).s * WORLD).toBeCloseTo(MIN_ROOT_PX);
    expect(zoomAt(v, 0, 0, 1e30).s * WORLD).toBeCloseTo(MAX_ROOT_PX);
  });

  it("keeps the point fixed even when clamped", () => {
    const v = fitView(VP);
    const before = toWorld(v, 50, 60);
    const after = toWorld(zoomAt(v, 50, 60, 1e30), 50, 60);
    expect(after.x).toBeCloseTo(before.x, 4);
  });
});

describe("panBy / pinchView", () => {
  it("pans without changing scale", () => {
    const v = panBy({ x: 1, y: 2, s: 3 }, 10, -4);
    expect(v).toEqual({ x: 11, y: -2, s: 3 });
  });

  it("pinch scales by finger distance ratio around the midpoint", () => {
    const v = fitView(VP);
    const a0 = [100, 300], b0 = [200, 300], a1 = [50, 300], b1 = [250, 300];
    const mid0 = toWorld(v, 150, 300);
    const z = pinchView(v, a0, b0, a1, b1);
    expect(z.s).toBeCloseTo(v.s * 2);
    const mid1 = toWorld(z, 150, 300);
    expect(mid1.x).toBeCloseTo(mid0.x, 6);
  });

  it("pinch also follows a moving midpoint", () => {
    const v = fitView(VP);
    const p = toWorld(v, 150, 300);
    const z = pinchView(v, [100, 300], [200, 300], [130, 320], [230, 320]);
    expect(z.s).toBeCloseTo(v.s);
    const q = toWorld(z, 180, 320);
    expect(q.x).toBeCloseTo(p.x, 6);
    expect(q.y).toBeCloseTo(p.y, 6);
  });
});

describe("computeVisible", () => {
  it("shows the root as 3x3: centre plus 8 empty ring cells", () => {
    const cells = computeVisible("root", none, fitView(VP), VP);
    expect(cells).toHaveLength(9);
    const center = cells.filter((c) => c.center);
    expect(center).toHaveLength(1);
    expect(center[0].goalId).toBe("root");
    const ring = cells.filter((c) => !c.center);
    expect(ring.map((c) => c.slot).sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(ring.every((c) => c.goalId === null && c.parentId === "root")).toBe(true);
  });

  it("places slots by SLOT_INDEX within the grid", () => {
    const v = fitView(VP);
    const cells = computeVisible("root", none, v, VP);
    const size = WORLD * v.s, cs = size / 3;
    for (const c of cells.filter((c) => !c.center)) {
      const i = SLOT_INDEX[c.slot!];
      expect(c.x).toBeCloseTo(v.x + (i % 3) * cs);
      expect(c.y).toBeCloseTo(v.y + Math.floor(i / 3) * cs);
    }
  });

  it("only expands a sub-grid for existing goals large enough", () => {
    const v = fitView(VP);
    const lookup: ChildLookup = (p, s) => (p === "root" && s === 0 ? "a" : undefined);
    const cs = (WORLD * v.s) / 3;
    expect(cs).toBeGreaterThan(EXPAND_PX);
    const cells = computeVisible("root", lookup, v, VP);
    // slot 0 expanded: root centre + 7 empty ring cells + (a centre + 8 empty ring cells)
    expect(cells).toHaveLength(9 - 1 + 9);
    expect(cells.find((c) => c.goalId === "a")!.center).toBe(true);
    // empty cells never expand, however large
    const zoomed = zoomAt(v, VP.w / 2, VP.h / 2, 4);
    const z = computeVisible("root", none, zoomed, VP);
    expect(z.length).toBeLessThanOrEqual(9);
  });

  it("collapses small cells to blocks and hides text below the threshold", () => {
    const small = { x: 10, y: 10, s: (COLLAPSE_PX * 3 - 3) / WORLD }; // cs just under 14
    expect(computeVisible("root", none, small, VP).every((c) => c.kind === "block")).toBe(true);

    const mid = { x: 10, y: 10, s: ((TEXT_PX - 2) * 3) / WORLD }; // 14 <= cs < 26
    const m = computeVisible("root", none, mid, VP);
    expect(m.every((c) => c.kind === "cell" && !c.showText)).toBe(true);

    const big = { x: 10, y: 10, s: ((TEXT_PX + 2) * 3) / WORLD };
    expect(computeVisible("root", none, big, VP).every((c) => c.kind === "cell" && c.showText)).toBe(true);
  });

  it("culls cells outside the viewport", () => {
    const v = zoomAt(fitView(VP), 10, 10, 3); // top-left region only
    const cells = computeVisible("root", none, v, VP);
    expect(cells.length).toBeLessThan(9);
    for (const c of cells) {
      expect(c.x + c.size).toBeGreaterThan(0);
      expect(c.y + c.size).toBeGreaterThan(0);
      expect(c.x).toBeLessThan(VP.w);
      expect(c.y).toBeLessThan(VP.h);
    }
  });

  it("stays bounded in a fully populated tree at extreme depth", () => {
    // zoom 1e8 into the middle of the screen: the viewport sits ~17 levels deep
    let v = fitView(VP);
    v = zoomAt(v, 180, 350, 1e8);
    const cells = computeVisible("root", full, v, VP);
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.length).toBeLessThan(400);
    for (const c of cells) {
      expect(Number.isFinite(c.x + c.y + c.w + c.h)).toBe(true);
      expect(c.w).toBeLessThan(VP.w + 2000);
      expect(c.h).toBeLessThan(VP.h + 2000);
    }
  });

  it("stays bounded when zoomed out over a fully populated tree", () => {
    const cells = computeVisible("root", full, fitView(VP), VP);
    expect(cells.length).toBeLessThan(400);
  });

  it("clips huge cells to the viewport region", () => {
    const v = zoomAt(fitView(VP), 100, 250, 1e6); // empty-ish world: huge cells
    const cells = computeVisible("root", none, v, VP);
    expect(cells.length).toBeGreaterThan(0);
    for (const c of cells) expect(c.w).toBeLessThan(VP.w + 1000);
  });

  it("keys are unique", () => {
    const cells = computeVisible("root", full, fitView(VP), VP);
    expect(new Set(cells.map((c) => c.key)).size).toBe(cells.length);
  });
});

describe("hitTest", () => {
  it("finds the text-visible cell under a point, ignoring blocks", () => {
    const v = fitView(VP);
    const cells = computeVisible("root", none, v, VP);
    const centre = hitTest(cells, VP.w / 2, VP.h / 2);
    expect(centre?.goalId).toBe("root");
    expect(hitTest(cells, 1, 1)).toBeUndefined();
    const tiny = computeVisible("root", none, { x: 10, y: 10, s: 0.05 }, VP);
    expect(hitTest(tiny, 20, 20)).toBeUndefined();
  });
});
