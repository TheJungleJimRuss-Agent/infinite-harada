import type { Goal, MapMode } from "./types";

export const MAX_CHILDREN = 8;

/** Child limit for a Mode: 8 in Mandala, unlimited in Free-form. */
export function maxChildren(mode: MapMode): number {
  return mode === "freeform" ? Infinity : MAX_CHILDREN;
}

/** Direct children of a goal, sorted by slot. */
export function childrenOf(goals: readonly Goal[], parentId: string): Goal[] {
  return goals.filter((g) => g.parentId === parentId).sort((a, b) => a.slot - b.slot);
}

/** Lowest unused slot (0-7) among the given siblings, or null if full. */
export function firstFreeSlot(siblings: readonly Goal[]): number | null {
  const used = new Set(siblings.map((s) => s.slot));
  for (let i = 0; i < MAX_CHILDREN; i++) if (!used.has(i)) return i;
  return null;
}

export function canAddChild(goals: readonly Goal[], parentId: string, mode: MapMode = "mandala"): boolean {
  return childrenOf(goals, parentId).length < maxChildren(mode);
}

/** True when every sibling has an integer slot in 0-7 and no two share one. */
export function hasUniqueSlots(siblings: readonly Goal[]): boolean {
  const seen = new Set<number>();
  for (const s of siblings) {
    if (!Number.isInteger(s.slot) || s.slot < 0 || s.slot >= MAX_CHILDREN) return false;
    if (seen.has(s.slot)) return false;
    seen.add(s.slot);
  }
  return true;
}

/** Ids of all descendants of rootId (root excluded). Safe against cycles. */
export function descendantIds(goals: readonly Goal[], rootId: string): string[] {
  const byParent = new Map<string, string[]>();
  for (const g of goals) {
    if (g.parentId === null) continue;
    const list = byParent.get(g.parentId);
    if (list) list.push(g.id);
    else byParent.set(g.parentId, [g.id]);
  }
  const out: string[] = [];
  const seen = new Set<string>();
  const stack = [...(byParent.get(rootId) ?? [])];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    stack.push(...(byParent.get(id) ?? []));
  }
  return out;
}
