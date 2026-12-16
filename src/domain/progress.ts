import { childrenOf, descendantIds } from "./tree";
import type { Goal } from "./types";

export interface Progress { done: number; total: number; ratio: number }

export type Status =
  | { kind: "none" }
  | { kind: "done" }
  | ({ kind: "progress" } & Progress);

/** Done direct children / direct children; null when the goal has none. */
export function progressOf(goals: readonly Goal[], id: string): Progress | null {
  const kids = childrenOf(goals, id);
  if (kids.length === 0) return null;
  const done = kids.filter((k) => k.done).length;
  return { done, total: kids.length, ratio: done / kids.length };
}

/** Display status: done wins, then progress for parents, else none. */
export function statusOf(goals: readonly Goal[], id: string): Status {
  const goal = goals.find((g) => g.id === id);
  if (goal?.done) return { kind: "done" };
  const p = progressOf(goals, id);
  return p ? { kind: "progress", ...p } : { kind: "none" };
}

/**
 * Re-derives `done` for `startId` and every ancestor above it: a parent is done
 * exactly when all its direct children are done. Returns only goals that changed.
 */
export function recomputeFrom(goals: readonly Goal[], startId: string, now: number): Goal[] {
  const byId = new Map(goals.map((g) => [g.id, { ...g }]));
  const changed = new Map<string, Goal>();
  const seen = new Set<string>();
  let id: string | null = startId;
  while (id !== null && !seen.has(id)) {
    seen.add(id);
    const node = byId.get(id);
    if (!node) break;
    const kids = [...byId.values()].filter((g) => g.parentId === id);
    if (kids.length > 0) {
      const done = kids.every((k) => k.done);
      if (node.done !== done) {
        node.done = done;
        node.updatedAt = now;
        changed.set(node.id, node);
      }
    }
    id = node.parentId;
  }
  return [...changed.values()];
}

/**
 * Toggles done on a goal. A leaf flips itself; a parent sets or clears its whole
 * subtree (target = the opposite of its current done flag). Ancestors are then
 * recomputed. Returns only the goals that changed, ready for a batch save.
 */
export function toggleDone(goals: readonly Goal[], id: string, now: number): Goal[] {
  const goal = goals.find((g) => g.id === id);
  if (!goal) return [];
  const target = !goal.done;
  const ids = new Set([id, ...descendantIds(goals, id)]);
  const next = goals.map((g) => (ids.has(g.id) && g.done !== target ? { ...g, done: target, updatedAt: now } : g));
  const changed = new Map<string, Goal>();
  next.forEach((g, i) => { if (g !== goals[i]) changed.set(g.id, g); });
  for (const g of recomputeFrom(next, goal.parentId ?? "", now)) changed.set(g.id, g);
  return [...changed.values()];
}
