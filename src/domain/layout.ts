import type { Goal } from "./types";

/** Root card size (world units). A Goal's card shrinks with depth: see depthScale. */
export const CARD_W = 160;
export const CARD_H = 64;
/** Smallest depth scale (15%): cards stop shrinking at depth 3. */
export const MIN_SCALE = 0.25;
/** Gap between neighbouring cards (world units at scale 1; shrinks with the smaller card's scale). */
const GAP = 12;
/** Parent-to-child ring spacing as a share of the no-overlap circle distance; cards are wide, so the full circle is roomier than needed. */
const RING_TIGHTNESS = 0.95;

/** Depth scale: root 100%, children 50%, grandchildren 25%, then the 15% floor. */
export function depthScale(depth: number): number {
  return Math.max(MIN_SCALE, 0.75 ** depth);
}
export function cardSize(depth: number): { w: number; h: number } {
  const k = depthScale(depth);
  return { w: CARD_W * k, h: CARD_H * k };
}
/** Minimum center distance so cards of the two depths cannot overlap (circumscribed circles plus a gap). */
function minDist(da: number, db: number): number {
  const ka = depthScale(da), kb = depthScale(db);
  return (Math.hypot(CARD_W, CARD_H) * (ka + kb)) / 2 + GAP * Math.min(ka, kb);
}

/** Depth (root = 0) of every Goal reachable from the root, collapsed or not. */
export function goalDepths(goals: readonly Goal[], rootId: string): globalThis.Map<string, number> {
  const kids = new globalThis.Map<string, string[]>();
  for (const g of goals) if (g.parentId !== null) { const l = kids.get(g.parentId); if (l) l.push(g.id); else kids.set(g.parentId, [g.id]); }
  const out = new globalThis.Map<string, number>([[rootId, 0]]);
  const stack = [rootId];
  while (stack.length) {
    const id = stack.pop()!;
    for (const c of kids.get(id) ?? []) if (!out.has(c)) { out.set(c, out.get(id)! + 1); stack.push(c); }
  }
  return out;
}

export interface Point { x: number; y: number }

const TAU = Math.PI * 2;

/**
 * Deterministic radial Layout of a Free-form map. Returns the card center of every
 * visible Goal (descendants of a collapsed Goal are left out). The root sits at (0, 0).
 * Each Goal's children share its angular sector in proportion to their (visible) leaf
 * counts, fanning clockwise from the top; every depth gets one ring radius that is
 * large enough for its closest neighbours (cards shrink with depth) not to overlap. A pinned Goal keeps
 * its stored x/y and carries its descendants with it.
 */
export function computeLayout(goals: readonly Goal[], rootId: string): globalThis.Map<string, Point> {
  const byId = new globalThis.Map<string, Goal>();
  const kids = new globalThis.Map<string, Goal[]>();
  for (const g of goals) {
    byId.set(g.id, g);
    if (g.parentId === null) continue;
    const list = kids.get(g.parentId);
    if (list) list.push(g); else kids.set(g.parentId, [g]);
  }
  const root = byId.get(rootId);
  const out = new globalThis.Map<string, Point>();
  if (!root) return out;
  for (const list of kids.values()) {
    list.sort((a, b) => a.slot - b.slot || a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
  const visibleKids = (g: Goal) => (g.collapsed ? [] : kids.get(g.id) ?? []);

  // Pass 1: visible nodes in DFS (= clockwise) order, with depth and subtree leaf weight.
  interface N { g: Goal; depth: number; parent: N | null; kids: N[]; w: number; mid: number; r: number }
  const rootN: N = { g: root, depth: 0, parent: null, kids: [], w: 1, mid: 0, r: 0 };
  const order: N[] = [];
  const seen = new Set<string>([rootId]);
  const walk = (n: N) => {
    order.push(n);
    for (const c of visibleKids(n.g)) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      n.kids.push({ g: c, depth: n.depth + 1, parent: n, kids: [], w: 1, mid: 0, r: 0 });
    }
    for (const k of n.kids) walk(k);
  };
  walk(rootN);
  for (let i = order.length - 1; i >= 0; i--) {
    const n = order[i];
    if (n.kids.length) n.w = n.kids.reduce((s, k) => s + k.w, 0);
  }

  // Pass 2: sector midpoints (angle clockwise from the top).
  // The root's circle is rotated so its first child sits at the top.
  const first = rootN.kids[0];
  const start = first ? -(TAU * first.w) / (2 * rootN.w) : 0;
  const sector = new globalThis.Map<N, [number, number]>([[rootN, [start, start + TAU]]]);
  for (const n of order) {
    const [lo, hi] = sector.get(n)!;
    n.mid = n === rootN ? 0 : (lo + hi) / 2;
    let a = lo;
    for (const k of n.kids) {
      const span = ((hi - lo) * k.w) / n.w;
      sector.set(k, [a, a + span]);
      a += span;
    }
  }

  // Pass 3: one radius per depth from the tightest neighbours at that depth.
  const byDepth: N[][] = [];
  for (const n of order) (byDepth[n.depth] ??= []).push(n);
  let prev = 0;
  for (let d = 1; d < byDepth.length; d++) {
    const ring = byDepth[d];
    const same = minDist(d, d);
    let r = prev + minDist(d - 1, d) * RING_TIGHTNESS;
    for (let i = 0; i < ring.length - 1 + (ring.length > 1 ? 1 : 0); i++) {
      const a = ring[i].mid, b = ring[(i + 1) % ring.length].mid;
      let gap = Math.abs(b - a);
      if (gap > TAU) gap -= TAU;
      gap = Math.min(gap, TAU - gap);
      // Chord 2 r sin(gap/2) must reach the same-depth minimum distance.
      r = Math.max(r, gap < 1e-9 ? Infinity : same / (2 * Math.sin(gap / 2)));
    }
    for (const n of ring) n.r = r;
    prev = r;
  }

  // Pass 4: positions, shifting a pinned Goal's whole branch. From depth 2 on, a card is pulled
  // along its ray from its parent as far in as it can go without touching a placed card, so
  // children of a small parent are not stranded on the shared ring radius.
  const CELL = CARD_W + 2 * GAP;
  const grid = new globalThis.Map<string, N[]>();
  const placed = new globalThis.Map<N, Point>();
  const key = (cx: number, cy: number) => `${cx},${cy}`;
  const free = (n: N, p: Point): boolean => {
    const { w, h } = cardSize(n.depth);
    const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL);
    for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iy = cy - 1; iy <= cy + 1; iy++) {
      for (const m of grid.get(key(ix, iy)) ?? []) {
        const q = placed.get(m)!, s2 = cardSize(m.depth);
        const gap = GAP * Math.min(depthScale(n.depth), depthScale(m.depth));
        if (Math.abs(p.x - q.x) < (w + s2.w) / 2 + gap && Math.abs(p.y - q.y) < (h + s2.h) / 2 + gap) return false;
      }
    }
    return true;
  };
  const put = (n: N, p: Point) => {
    placed.set(n, p);
    const k = key(Math.floor(p.x / CELL), Math.floor(p.y / CELL));
    const l = grid.get(k);
    if (l) l.push(n); else grid.set(k, [n]);
    out.set(n.g.id, p);
  };
  const shift = new globalThis.Map<N, Point>([[rootN, { x: 0, y: 0 }]]);
  // Shallow cards are placed first, so deeper ones compact against every card above them.
  const byDepthOrder = [...order].sort((a, b) => a.depth - b.depth);
  for (const n of byDepthOrder) {
    const base: Point = { x: n.r * Math.sin(n.mid), y: -n.r * Math.cos(n.mid) };
    let off = n.parent ? shift.get(n.parent)! : { x: 0, y: 0 };
    if (n.g.pinned && n.parent) off = { x: n.g.x - base.x, y: n.g.y - base.y };
    shift.set(n, off);
    let pos: Point = { x: base.x + off.x, y: base.y + off.y };
    if (n.depth >= 2 && !n.g.pinned) {
      // Offset from the parent's final position along the original parent-to-child vector.
      const pp = placed.get(n.parent!)!;
      const pb = { x: n.parent!.r * Math.sin(n.parent!.mid) + shift.get(n.parent!)!.x, y: -n.parent!.r * Math.cos(n.parent!.mid) + shift.get(n.parent!)!.y };
      const vx = pos.x - pb.x, vy = pos.y - pb.y;
      for (let t = 0.2; t <= 8; t += 0.05) {
        const cand = { x: pp.x + vx * t, y: pp.y + vy * t };
        if (free(n, cand)) { pos = cand; break; }
        if (t >= 1 && t < 1.05) pos = { x: pp.x + vx, y: pp.y + vy };
      }
      shift.set(n, { x: pos.x - base.x, y: pos.y - base.y });
    }
    put(n, pos);
  }
  return out;
}

export interface Bounds { minX: number; minY: number; maxX: number; maxY: number }

/** Bounding box of all cards, each with its own depth size (depths omitted = every card at the root size). */
export function layoutBounds(l: ReadonlyMap<string, Point>, depths?: ReadonlyMap<string, number>): Bounds {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [id, p] of l) {
    const { w, h } = cardSize(depths?.get(id) ?? 0);
    minX = Math.min(minX, p.x - w / 2); maxX = Math.max(maxX, p.x + w / 2);
    minY = Math.min(minY, p.y - h / 2); maxY = Math.max(maxY, p.y + h / 2);
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : { minX: -CARD_W / 2, minY: -CARD_H / 2, maxX: CARD_W / 2, maxY: CARD_H / 2 };
}
