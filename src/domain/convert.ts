import { computeLayout } from "./layout";
import { MAX_CHILDREN } from "./tree";
import type { Goal, Map } from "./types";

/** Ring slots in clockwise order starting at the top of a Mandala grid (slot 1 is the top cell). */
const CLOCKWISE_SLOTS: readonly number[] = [1, 2, 4, 7, 6, 5, 3, 0];

export interface Offender { id: string; text: string; count: number }

/** What a Conversion writes (`map` plus the `goals` that changed) and the exact state to restore for Undo. */
export interface ConvertOk {
  ok: true;
  map: Map;
  goals: Goal[];
  prior: { map: Map; goals: Goal[] };
}
export type ConvertResult = ConvertOk | { ok: false; offenders: Offender[] };

function group(goals: readonly Goal[]): globalThis.Map<string, Goal[]> {
  const kids = new globalThis.Map<string, Goal[]>();
  for (const g of goals) {
    if (g.parentId === null) continue;
    const list = kids.get(g.parentId);
    if (list) list.push(g); else kids.set(g.parentId, [g]);
  }
  return kids;
}

/** Collects the goals that differ from `next` and pairs them with their originals for Undo. */
function finish(map: Map, mode: Map["mode"], goals: readonly Goal[], next: globalThis.Map<string, Goal>, now: number): ConvertOk {
  const changed: Goal[] = [], prior: Goal[] = [];
  for (const g of goals) {
    const n = next.get(g.id)!;
    if (n.slot === g.slot && n.x === g.x && n.y === g.y && (n.pinned ?? false) === (g.pinned ?? false) && (n.collapsed ?? false) === (g.collapsed ?? false)) continue;
    changed.push({ ...n, updatedAt: now });
    prior.push(g);
  }
  return { ok: true, map: { ...map, mode, updatedAt: now }, goals: changed, prior: { map, goals: prior } };
}

/**
 * Mandala to Free-form (always works). Free-form positions are computed in memory by Layout, so
 * there is nothing to seed except sibling order: each parent's children are renumbered 0..n-1 in
 * clockwise-from-the-top ring order, which is the order Layout fans them out, so the map keeps
 * its reading order. Stored x/y stay as they are; pinned and collapsed are cleared.
 */
export function toFreeForm(map: Map, goals: readonly Goal[], now: number): ConvertOk {
  const next = new globalThis.Map<string, Goal>();
  for (const g of goals) next.set(g.id, { ...g, pinned: false, collapsed: false });
  for (const list of group(goals).values()) {
    const rank = (g: Goal) => { const i = CLOCKWISE_SLOTS.indexOf(g.slot); return i < 0 ? CLOCKWISE_SLOTS.length : i; };
    list.sort((a, b) => rank(a) - rank(b) || a.slot - b.slot || a.createdAt - b.createdAt);
    list.forEach((g, i) => { next.get(g.id)!.slot = i; });
  }
  return finish(map, "freeform", goals, next, now);
}

/**
 * Free-form to Mandala. Refuses (offenders in tree order) when any Goal has more than 8 children.
 * Otherwise each parent's children take the ring Slots (1,2,4,7,6,5,3,0) in clockwise angle order from the top, measured on
 * the in-memory Layout (collapsed branches opened, pins honored); x/y reset to the Mandala
 * default (0, 0, as Mandala never stores positions); pinned and collapsed are cleared.
 */
export function toMandala(map: Map, goals: readonly Goal[], now: number): ConvertResult {
  const kids = group(goals);
  const byId = new globalThis.Map(goals.map((g) => [g.id, g]));
  const offenders: Offender[] = [];
  const queue = [map.rootGoalId];
  const seen = new Set(queue);
  for (let i = 0; i < queue.length; i++) {
    const list = (kids.get(queue[i]) ?? []).sort((a, b) => a.slot - b.slot || a.createdAt - b.createdAt);
    if (list.length > MAX_CHILDREN) offenders.push({ id: queue[i], text: byId.get(queue[i])?.text ?? "", count: list.length });
    for (const k of list) if (!seen.has(k.id)) { seen.add(k.id); queue.push(k.id); }
  }
  if (offenders.length) return { ok: false, offenders };

  const layout = computeLayout(goals.map((g) => (g.collapsed ? { ...g, collapsed: false } : g)), map.rootGoalId);
  const angle = (parent: Goal, g: Goal) => {
    const p = layout.get(parent.id), c = layout.get(g.id);
    if (!p || !c) return 0;
    return (Math.atan2(c.x - p.x, -(c.y - p.y)) + 2 * Math.PI) % (2 * Math.PI);
  };
  const next = new globalThis.Map<string, Goal>();
  for (const g of goals) next.set(g.id, { ...g, x: 0, y: 0, pinned: false, collapsed: false });
  for (const [pid, list] of kids) {
    const parent = byId.get(pid);
    if (!parent) continue;
    // Angles within a hair of each other (float noise at the top) are ties: keep stored order.
    const a = new globalThis.Map(list.map((g) => [g.id, Math.round(angle(parent, g) * 1e6) / 1e6]));
    [...list].sort((x, y) => a.get(x.id)! - a.get(y.id)! || x.slot - y.slot || x.createdAt - y.createdAt)
      .forEach((g, i) => { next.get(g.id)!.slot = CLOCKWISE_SLOTS[i]; });
  }
  return finish(map, "mandala", goals, next, now);
}
