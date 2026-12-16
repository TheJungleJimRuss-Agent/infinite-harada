import { recomputeFrom } from "./progress";
import { canAddChild, childrenOf, descendantIds, firstFreeSlot } from "./tree";
import type { Point } from "./layout";
import type { Goal, Map } from "./types";

/**
 * A new, empty Free-form child of `parentId`, or null when the parent is missing.
 * Its slot is only a stable sibling order (one past the highest used), so Layout
 * places it after its siblings: the next free angle around the parent.
 */
export function newFreeformChild(
  goals: readonly Goal[], parentId: string, mapId: string, id: string, now: number,
): Goal | null {
  if (!goals.some((g) => g.id === parentId) || !canAddChild(goals, parentId, "freeform")) return null;
  const slot = childrenOf(goals, parentId).reduce((m, s) => Math.max(m, s.slot + 1), 0);
  return { id, mapId, parentId, text: "", slot, x: 0, y: 0, done: false, notes: "", createdAt: now, updatedAt: now };
}

export interface DeletePlan {
  /** The goal and all its descendants. */
  ids: string[];
  /** Ancestors whose done flag changes once the subtree is gone. */
  fixed: Goal[];
}

/** What deleting a goal removes, plus the roll-up fixes for its ancestors. The root cannot be deleted. */
export function planDelete(goals: readonly Goal[], id: string, now: number): DeletePlan | null {
  const goal = goals.find((g) => g.id === id);
  if (!goal || goal.parentId === null) return null;
  const ids = [id, ...descendantIds(goals, id)];
  const gone = new Set(ids);
  const rest = goals.filter((g) => !gone.has(g.id));
  return { ids, fixed: recomputeFrom(rest, goal.parentId, now) };
}

/**
 * Dragging `id` by (dx, dy): the goal and every descendant move by the same offset from where
 * Layout currently draws them (stored x/y for hidden ones), and only `id` becomes pinned.
 * Layout then keeps non-pinned descendants relative to their pinned ancestor.
 */
export function moveSubtree(
  goals: readonly Goal[], layout: ReadonlyMap<string, Point>, id: string, dx: number, dy: number, now: number,
): Goal[] {
  const top = goals.find((g) => g.id === id);
  if (!top) return [];
  const ids = new Set([id, ...descendantIds(goals, id)]);
  const out: Goal[] = [];
  for (const g of goals) {
    if (!ids.has(g.id)) continue;
    const p = layout.get(g.id) ?? { x: g.x, y: g.y };
    out.push({ ...g, x: p.x + dx, y: p.y + dy, updatedAt: now, ...(g.id === id ? { pinned: true } : {}) });
  }
  return out;
}

/** Goals changed by unpinning: the one `onlyId`, or every pinned goal (Re-layout). */
export function clearPins(goals: readonly Goal[], now: number, onlyId?: string): Goal[] {
  return goals
    .filter((g) => g.pinned && (onlyId === undefined || g.id === onlyId))
    .map((g) => ({ ...g, pinned: false, updatedAt: now }));
}

/**
 * Goals changed by Collapsing (or expanding) `id`. Only a Goal that has children can be
 * collapsed; nothing changes when it is already in the requested state. Descendants are untouched.
 */
export function setCollapsed(goals: readonly Goal[], id: string, collapsed: boolean, now: number): Goal[] {
  const g = goals.find((x) => x.id === id);
  if (!g || (g.collapsed ?? false) === collapsed) return [];
  if (collapsed && !goals.some((x) => x.parentId === id)) return [];
  return [{ ...g, collapsed, updatedAt: now }];
}

/** done/total over ALL descendants (visible or hidden) for each collapsed Goal that has any. */
export function collapsedRollups(
  goals: readonly Goal[], isDone: (g: Goal) => boolean = (g) => g.done,
): globalThis.Map<string, { done: number; total: number }> {
  const out = new globalThis.Map<string, { done: number; total: number }>();
  const done = new Set(goals.filter(isDone).map((x) => x.id));
  for (const g of goals) {
    if (!g.collapsed) continue;
    const ids = descendantIds(goals, g.id);
    if (ids.length === 0) continue;
    out.set(g.id, { done: ids.filter((i) => done.has(i)).length, total: ids.length });
  }
  return out;
}

/** A new child Goal of `parentId` named `text` for the Map's mode, or null when the parent is missing or full. */
export function newChild(map: Map, goals: readonly Goal[], parentId: string, text: string, id: string, now: number): Goal | null {
  if (!goals.some((g) => g.id === parentId) || !canAddChild(goals, parentId, map.mode)) return null;
  if (map.mode === "freeform") {
    const g = newFreeformChild(goals, parentId, map.id, id, now);
    return g && { ...g, text };
  }
  const slot = firstFreeSlot(childrenOf(goals, parentId));
  return slot === null ? null : { id, mapId: map.id, parentId, text, slot, x: 0, y: 0, done: false, notes: "", createdAt: now, updatedAt: now };
}
