import { describe, expect, it } from "vitest";
import { CARD_H } from "../domain/layout";
import { addHandleCenter, fitBoundsView, hitCard, visibleCards, visibleEdges } from "./freeformView";

const vp = { w: 400, h: 800 };

describe("freeform view", () => {
  it("fits bounds inside the viewport, centered", () => {
    const v = fitBoundsView({ minX: -1000, minY: -500, maxX: 1000, maxY: 500 }, vp);
    expect(v.s * 2000).toBeLessThanOrEqual(vp.w);
    expect(v.x + 0 * v.s).toBeCloseTo(vp.w / 2);
  });

  it("culls cards that are far off screen", () => {
    const layout = new Map([["a", { x: 0, y: 0 }], ["b", { x: 100000, y: 0 }]]);
    const cards = visibleCards(layout, { x: 200, y: 400, s: 1 }, vp);
    expect(cards.map((c) => c.id)).toEqual(["a"]);
  });

  it("collapses to blocks when small and hides text below the threshold", () => {
    const layout = new Map([["a", { x: 0, y: 0 }]]);
    const tiny = visibleCards(layout, { x: 200, y: 400, s: 10 / CARD_H }, vp)[0];
    expect(tiny.kind).toBe("block");
    const mid = visibleCards(layout, { x: 200, y: 400, s: 20 / CARD_H }, vp)[0];
    expect(mid.kind).toBe("card");
    expect(mid.showText).toBe(false);
    const big = visibleCards(layout, { x: 200, y: 400, s: 1 }, vp)[0];
    expect(big.showText).toBe(true);
    expect(big.w).toBe(160);
  });

  it("sizes each card by its own depth and judges block/text on that size", () => {
    const layout = new Map([["r", { x: 0, y: 0 }], ["c", { x: 100, y: 0 }], ["g", { x: 200, y: 0 }], ["d", { x: 300, y: 0 }]]);
    const depths = new Map([["r", 0], ["c", 1], ["g", 2], ["d", 5]]);
    const by = Object.fromEntries(visibleCards(layout, { x: 100, y: 400, s: 0.5 }, { w: 800, h: 800 }, depths).map((c) => [c.id, c]));
    expect(by.r.h).toBe(CARD_H * 0.5);
    expect(by.c.h).toBe(CARD_H * 0.75 * 0.5);
    expect(by.g.h).toBe(CARD_H * 0.5625 * 0.5);
    expect(by.d.h).toBeCloseTo(CARD_H * 0.25 * 0.5);
    expect(by.d.k).toBe(0.25);
    expect([by.r.showText, by.c.showText, by.g.showText]).toEqual([true, false, false]); // 32px, 16px, 8px
    expect([by.r.kind, by.c.kind, by.g.kind, by.d.kind]).toEqual(["card", "card", "card", "block"]);
  });

  it("tags connectors with the child's depth scale", () => {
    const layout = new Map([["a", { x: 0, y: 0 }], ["b", { x: 100, y: 0 }]]);
    const e = visibleEdges([["a", "b"]], layout, { x: 200, y: 400, s: 1 }, vp, new Map([["a", 0], ["b", 2]]));
    expect(e[0].k).toBe(0.5625);
  });

  it("keeps only connectors that touch the viewport", () => {
    const layout = new Map([["a", { x: 0, y: 0 }], ["b", { x: 100, y: 0 }], ["c", { x: 50000, y: 0 }], ["d", { x: 50100, y: 0 }]]);
    const edges = visibleEdges([["a", "b"], ["c", "d"]], layout, { x: 200, y: 400, s: 1 }, vp);
    expect(edges).toHaveLength(1);
  });
});

describe("hitCard and addHandleCenter", () => {
  const cards = [
    { id: "a", x: 0, y: 0, w: 100, h: 40, kind: "card" as const, showText: true, k: 1 },
    { id: "b", x: 50, y: 0, w: 100, h: 40, kind: "card" as const, showText: true, k: 1 },
  ];
  it("lets a tap just outside a tiny card still select it", () => {
    const tiny = [{ id: "t", x: 100, y: 100, w: 12, h: 5, kind: "block" as const, showText: false, k: 0.25 }];
    expect(hitCard(tiny, 106, 102)).toBe("t");
    expect(hitCard(tiny, 106, 109)).toBe("t"); // within the 24px minimum hit slop
    expect(hitCard(tiny, 106, 140)).toBeNull();
  });
  it("returns the topmost card under the point", () => {
    expect(hitCard(cards, 10, 10)).toBe("a");
    expect(hitCard(cards, 75, 10)).toBe("b");
    expect(hitCard(cards, 300, 10)).toBeNull();
  });
  it("puts the + handle outside the card, away from the parent", () => {
    const h = addHandleCenter(cards[0], { x: -100, y: 20 }, { x: 50, y: 20 }, 20);
    expect(h.x).toBeGreaterThan(100);
    expect(h.y).toBeCloseTo(20);
    const up = addHandleCenter(cards[0], null, { x: 0, y: 0 }, 20);
    expect(up.y).toBeLessThan(0);
  });
});
