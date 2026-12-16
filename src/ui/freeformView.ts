/** Pure view math for the Free-form canvas, built on the shared viewMath transform. */
import { cardSize, depthScale, type Bounds, type Point } from "../domain/layout";
import { CLIP_MARGIN, COLLAPSE_PX, TEXT_PX, type ScaleLimits, type View, type Viewport } from "./viewMath";

export const FIT_MARGIN = 0.9;
/** Zoom range relative to the fit scale (and an absolute ceiling). */
export const MAX_SCALE = 8;

export function fitBoundsView(b: Bounds, vp: Viewport): View {
  const w = b.maxX - b.minX, h = b.maxY - b.minY;
  const s = Math.min((vp.w * FIT_MARGIN) / w, (vp.h * FIT_MARGIN) / h, 1.5);
  return { s, x: vp.w / 2 - ((b.minX + b.maxX) / 2) * s, y: vp.h / 2 - ((b.minY + b.maxY) / 2) * s };
}

export function freeformLimits(b: Bounds, vp: Viewport): ScaleLimits {
  return { min: Math.min(fitBoundsView(b, vp).s * 0.5, MAX_SCALE), max: MAX_SCALE };
}

export interface FreeformCard {
  id: string;
  /** Top-left of the card in screen px, and its size. */
  x: number; y: number; w: number; h: number;
  /** "block" = solid colored chip when too small to read. */
  kind: "block" | "card";
  showText: boolean;
  /** Depth scale of this card (1 = root size); the UI scales its fonts, borders and buttons with it. */
  k: number;
}

/** `k` is the child's depth scale (connector stroke scales with it). */
export interface FreeformEdge { x1: number; y1: number; x2: number; y2: number; k: number }

function onScreen(x: number, y: number, w: number, h: number, vp: Viewport): boolean {
  return x + w > -CLIP_MARGIN && y + h > -CLIP_MARGIN && x < vp.w + CLIP_MARGIN && y < vp.h + CLIP_MARGIN;
}

/**
 * Cards inside the viewport (plus margin). Each card is sized by its own depth, and the
 * collapse/text thresholds (same as Mandala) apply to that on-screen height.
 */
export function visibleCards(
  layout: ReadonlyMap<string, Point>, view: View, vp: Viewport, depths?: ReadonlyMap<string, number>,
): FreeformCard[] {
  const out: FreeformCard[] = [];
  for (const [id, p] of layout) {
    const d = depths?.get(id) ?? 0;
    const sz = cardSize(d);
    const w = sz.w * view.s, h = sz.h * view.s;
    const x = view.x + p.x * view.s - w / 2, y = view.y + p.y * view.s - h / 2;
    if (!onScreen(x, y, w, h, vp)) continue;
    const kind = h < COLLAPSE_PX ? "block" : "card";
    out.push({ id, x, y, w, h, kind, showText: kind === "card" && h >= TEXT_PX, k: depthScale(d) });
  }
  return out;
}

/** Parent-to-child connectors whose bounding box touches the viewport (plus margin). */
export function visibleEdges(
  pairs: readonly (readonly [string, string])[], layout: ReadonlyMap<string, Point>, view: View, vp: Viewport, depths?: ReadonlyMap<string, number>,
): FreeformEdge[] {
  const out: FreeformEdge[] = [];
  for (const [a, b] of pairs) {
    const pa = layout.get(a), pb = layout.get(b);
    if (!pa || !pb) continue;
    const x1 = view.x + pa.x * view.s, y1 = view.y + pa.y * view.s;
    const x2 = view.x + pb.x * view.s, y2 = view.y + pb.y * view.s;
    const minX = Math.min(x1, x2), minY = Math.min(y1, y2);
    if (onScreen(minX, minY, Math.abs(x1 - x2), Math.abs(y1 - y2), vp)) out.push({ x1, y1, x2, y2, k: depthScale(depths?.get(b) ?? 0) });
  }
  return out;
}

/** A card smaller than this (px) on a side still gets a tap area of this size (centered on it). */
export const MIN_HIT_PX = 24;

/** Id of the topmost card under a screen point, else the nearest card whose padded tap area holds it, else null. */
export function hitCard(cards: readonly FreeformCard[], px: number, py: number): string | null {
  for (let i = cards.length - 1; i >= 0; i--) {
    const c = cards[i];
    if (px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h) return c.id;
  }
  let best: string | null = null, bestD = Infinity;
  for (let i = cards.length - 1; i >= 0; i--) {
    const c = cards[i];
    if (c.w >= MIN_HIT_PX && c.h >= MIN_HIT_PX) continue;
    const padX = Math.max(0, (MIN_HIT_PX - c.w) / 2), padY = Math.max(0, (MIN_HIT_PX - c.h) / 2);
    if (px < c.x - padX || px > c.x + c.w + padX || py < c.y - padY || py > c.y + c.h + padY) continue;
    const d = Math.hypot(px - (c.x + c.w / 2), py - (c.y + c.h / 2));
    if (d < bestD) { bestD = d; best = c.id; }
  }
  return best;
}

/**
 * Screen center of the + handle for a card: just outside the card, on the side facing
 * away from its parent (straight up for the root), so it points where children fan out.
 */
export function addHandleCenter(card: FreeformCard, parent: Point | null, self: Point, radius: number): { x: number; y: number } {
  let dx = 0, dy = -1;
  if (parent) {
    const len = Math.hypot(self.x - parent.x, self.y - parent.y);
    if (len > 1e-6) { dx = (self.x - parent.x) / len; dy = (self.y - parent.y) / len; }
  }
  const hw = card.w / 2, hh = card.h / 2;
  // Distance from the card center to its edge along (dx, dy).
  const edge = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  const d = edge + radius * 0.6;
  return { x: card.x + hw + dx * d, y: card.y + hh + dy * d };
}
