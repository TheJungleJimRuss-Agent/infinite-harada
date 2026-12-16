/**
 * Pure view math for the mandala canvas: pan/zoom transform, semantic-zoom
 * thresholds and the visible-cell computation. No DOM, no React.
 *
 * Screen = world * s + (x, y). The root grid is WORLD units wide, so its
 * on-screen size is WORLD * s.
 */

export interface View { x: number; y: number; s: number }
export interface Viewport { w: number; h: number }

/** World size of the root grid. */
export const WORLD = 1000;
/** Cells smaller than this (px) collapse to solid blocks. */
export const COLLAPSE_PX = 14;
/** Text is shown on cells at least this big (px). */
export const TEXT_PX = 26;
/** An existing goal's cell at least this big (px) renders its own 3x3 sub-grid. */
export const EXPAND_PX = 90;
/** Sub-grid inset as a fraction of its parent cell. */
export const GRID_PAD = 0.04;
export const MIN_ROOT_PX = 40;
export const MAX_ROOT_PX = 1e11;
/** Rects are clipped to the viewport plus this margin (px), keeping CSS values sane. */
export const CLIP_MARGIN = 200;

/** Grid index (0-8, row-major) for ring slots 0-7. Index 4 is the centre. */
export const SLOT_INDEX: readonly number[] = [0, 1, 2, 3, 5, 6, 7, 8];

/** Returns the id of the child of `parentId` in `slot`, or undefined when empty. */
export type ChildLookup = (parentId: string, slot: number) => string | undefined;

export function fitView(vp: Viewport): View {
  const size = Math.max(MIN_ROOT_PX, Math.min(vp.w, vp.h) * 0.95);
  const s = size / WORLD;
  return { s, x: (vp.w - size) / 2, y: (vp.h - size) / 2 };
}

export function panBy(v: View, dx: number, dy: number): View {
  return { x: v.x + dx, y: v.y + dy, s: v.s };
}

export interface ScaleLimits { min: number; max: number }
const MANDALA_LIMITS: ScaleLimits = { min: MIN_ROOT_PX / WORLD, max: MAX_ROOT_PX / WORLD };

/** Multiplies the scale by k (clamped), keeping the screen point (px, py) fixed. */
export function zoomAt(v: View, px: number, py: number, k: number, limits: ScaleLimits = MANDALA_LIMITS): View {
  const s = Math.min(Math.max(v.s * k, limits.min), limits.max);
  const r = s / v.s;
  return { x: px - (px - v.x) * r, y: py - (py - v.y) * r, s };
}

/** Two-finger gesture: scale by the distance ratio, follow the midpoint. */
export function pinchView(
  v: View, a0: readonly number[], b0: readonly number[], a1: readonly number[], b1: readonly number[],
  limits: ScaleLimits = MANDALA_LIMITS,
): View {
  const d0 = Math.hypot(a0[0] - b0[0], a0[1] - b0[1]);
  const d1 = Math.hypot(a1[0] - b1[0], a1[1] - b1[1]);
  const m0x = (a0[0] + b0[0]) / 2, m0y = (a0[1] + b0[1]) / 2;
  const m1x = (a1[0] + b1[0]) / 2, m1y = (a1[1] + b1[1]) / 2;
  const z = d0 > 0 && d1 > 0 ? zoomAt(v, m0x, m0y, d1 / d0, limits) : v;
  return panBy(z, m1x - m0x, m1y - m0y);
}

export interface VisibleCell {
  key: string;
  /** "block" = collapsed solid block, "cell" = full cell. */
  kind: "block" | "cell";
  /** Rect in screen px, clipped to viewport + margin. */
  x: number; y: number; w: number; h: number;
  /** Unclipped on-screen size (px). */
  size: number;
  /** Goal shown here; null for an empty ring cell. */
  goalId: string | null;
  /** Parent goal of an empty/ring cell; null for a grid centre. */
  parentId: string | null;
  /** Ring slot 0-7; null for a grid centre. */
  slot: number | null;
  /** True for the centre cell of a grid (the grid owner's own text). */
  center: boolean;
  showText: boolean;
}

/** Cells to render for the current view: culled, collapsed and clipped. */
export function computeVisible(
  rootId: string, child: ChildLookup, view: View, vp: Viewport,
): VisibleCell[] {
  const out: VisibleCell[] = [];
  const lo = -CLIP_MARGIN, hiX = vp.w + CLIP_MARGIN, hiY = vp.h + CLIP_MARGIN;

  const emit = (
    cx: number, cy: number, cs: number, goalId: string | null,
    parentId: string | null, slot: number | null, center: boolean,
  ) => {
    const x = Math.max(cx, lo), y = Math.max(cy, lo);
    const w = Math.min(cx + cs, hiX) - x, h = Math.min(cy + cs, hiY) - y;
    const key = goalId ? `g:${goalId}` : `e:${parentId}:${slot}`;
    const kind = cs < COLLAPSE_PX ? "block" : "cell";
    out.push({ key, kind, x, y, w, h, size: cs, goalId, parentId, slot, center, showText: kind === "cell" && cs >= TEXT_PX });
  };

  const grid = (goalId: string, x: number, y: number, size: number) => {
    const cs = size / 3;
    for (let i = 0; i < 9; i++) {
      const cx = x + (i % 3) * cs, cy = y + Math.floor(i / 3) * cs;
      if (cx >= vp.w || cy >= vp.h || cx + cs <= 0 || cy + cs <= 0) continue;
      if (i === 4) { emit(cx, cy, cs, goalId, null, null, true); continue; }
      const slot = SLOT_INDEX.indexOf(i);
      const childId = child(goalId, slot);
      if (childId !== undefined && cs >= EXPAND_PX) {
        const pad = cs * GRID_PAD;
        grid(childId, cx + pad, cy + pad, cs - 2 * pad);
      } else {
        emit(cx, cy, cs, childId ?? null, goalId, slot, false);
      }
    }
  };

  grid(rootId, view.x, view.y, WORLD * view.s);
  return out;
}

/** Topmost text-visible cell containing the screen point, if any. */
export function hitTest(cells: readonly VisibleCell[], px: number, py: number): VisibleCell | undefined {
  for (let i = cells.length - 1; i >= 0; i--) {
    const c = cells[i];
    if (c.showText && px >= c.x && px < c.x + c.w && py >= c.y && py < c.y + c.h) return c;
  }
  return undefined;
}
