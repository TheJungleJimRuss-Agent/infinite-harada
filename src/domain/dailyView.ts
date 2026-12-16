import { checklist, dayProgress, isDailyNow, isItemChecked, type DailySnapshot } from "./daily";
import type { Goal } from "./types";

/** How a goal shows today on a canvas card. `check` toggles a Check on the goal itself. */
export type DailyCard =
  | { kind: "check"; checked: boolean }
  | { kind: "progress"; checked: number; total: number }
  | { kind: "idle" };

export interface ChildStats { done: number; total: number }

export interface DailyView {
  /** Goals that are Daily goals, or items of a Daily goal's Checklist, with their card for today. */
  cards: globalThis.Map<string, DailyCard>;
  /** Effective done of every goal touched by Daily: null = ignored by roll-ups (nothing due). */
  done: globalThis.Map<string, boolean | null>;
  /** Replacement child stats: null removes the goal's stats. */
  stats: globalThis.Map<string, ChildStats | null>;
}

const EMPTY: DailyView = { cards: new globalThis.Map(), done: new globalThis.Map(), stats: new globalThis.Map() };

/** Today's Daily state for every goal, including the roll-up to ancestors (spec: a Daily goal counts complete
 * only when today's requirement is met, and is ignored when nothing is due). */
export function dailyView(s: DailySnapshot, today: string): DailyView {
  const dailyIds = new Set<string>();
  for (const c of s.schedule) if (isDailyNow(s.schedule, c.goalId)) dailyIds.add(c.goalId);
  if (dailyIds.size === 0) return EMPTY;

  const byId = new globalThis.Map(s.goals.map((g) => [g.id, g]));
  const kidsOf = new globalThis.Map<string, Goal[]>();
  for (const g of s.goals) if (g.parentId !== null) (kidsOf.get(g.parentId)?.push(g) ?? kidsOf.set(g.parentId, [g]));

  const cards = new globalThis.Map<string, DailyCard>();
  const stats = new globalThis.Map<string, ChildStats | null>();
  for (const id of dailyIds) {
    const g = byId.get(id);
    if (!g) continue;
    const items = checklist(s, id, today);
    const hasKids = kidsOf.has(id);
    if (items.length === 0) {
      cards.set(id, { kind: "idle" });
      if (hasKids) stats.set(id, null);
    } else if (items.length === 1 && items[0].kind === "self") {
      cards.set(id, { kind: "check", checked: isItemChecked(s, items[0], today) });
    } else {
      const p = dayProgress(s, id, today);
      cards.set(id, { kind: "progress", checked: p.checked, total: p.total });
      stats.set(id, { done: p.checked, total: p.total });
    }
    for (const k of kidsOf.get(id) ?? []) {
      if (dailyIds.has(k.id)) continue;
      const item = items.find((i) => i.id === k.id);
      cards.set(k.id, item ? { kind: "check", checked: isItemChecked(s, item, today) } : { kind: "idle" });
    }
  }

  const done = new globalThis.Map<string, boolean | null>();
  const memo = new globalThis.Map<string, { done: boolean | null; daily: boolean }>();
  const eff = (g: Goal): { done: boolean | null; daily: boolean } => {
    const hit = memo.get(g.id);
    if (hit) return hit;
    let r: { done: boolean | null; daily: boolean };
    const card = cards.get(g.id);
    const kids = kidsOf.get(g.id) ?? [];
    const rs = kids.map(eff); // always visit, so goals below a Daily goal are also evaluated
    if (card) {
      r = { daily: true, done: card.kind === "idle" ? null : card.kind === "check" ? card.checked : card.checked === card.total };
    } else if (rs.some((x) => x.daily)) {
      const counted = rs.filter((x) => x.done !== null);
      r = { daily: true, done: counted.length === 0 ? null : counted.every((x) => x.done) };
      stats.set(g.id, counted.length === 0 ? null : { done: counted.filter((x) => x.done).length, total: counted.length });
    } else r = { daily: false, done: g.done };
    memo.set(g.id, r);
    if (r.daily) done.set(g.id, r.done);
    return r;
  };
  for (const g of s.goals) eff(g);
  return { cards, done, stats };
}
