import { useMemo } from "react";
import type { DailySnapshot } from "../domain/daily";
import { dailyView, type ChildStats, type DailyCard } from "../domain/dailyView";
import type { Goal } from "../domain/types";

export type { ChildStats };

/** done/total direct children per parent goal. */
export function childStats(goals: readonly Goal[]): globalThis.Map<string, ChildStats> {
  const m = new globalThis.Map<string, ChildStats>();
  for (const g of goals) {
    if (g.parentId === null) continue;
    const e = m.get(g.parentId) ?? { done: 0, total: 0 };
    e.total++;
    if (g.done) e.done++;
    m.set(g.parentId, e);
  }
  return m;
}

const NO_CARDS = new globalThis.Map<string, DailyCard>();

/** Child progress per goal and today's Daily cards, shared by both canvases. With Daily data, a Daily goal's
 * progress is its Checklist, and ancestors roll up Daily goals by today's requirement. */
export function useGoalStats(goals: readonly Goal[], daily: DailySnapshot | null = null, today = "") {
  return useMemo(() => {
    const stats = childStats(goals);
    const view = daily ? dailyView(daily, today) : null;
    if (!view || view.cards.size === 0) return { stats, cards: NO_CARDS, doneOf: (g: Goal) => g.done };
    for (const [id, s] of view.stats) { if (s) stats.set(id, s); else stats.delete(id); }
    return { stats, cards: view.cards, doneOf: (g: Goal) => { const d = view.done.get(g.id); return d === undefined ? g.done : d === true; } };
  }, [goals, daily, today]);
}
