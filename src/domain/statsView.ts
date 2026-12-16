import { addDays, weekdayOf } from "./dates";
import { completionRate, heatmapValue, isDailyNow, streakOrNull, type DailySnapshot, type Rate, type Streaks } from "./daily";
import type { Map } from "./types";

export interface HeatCell {
  date: string;
  /** Share of required items checked (0-1); null = neutral (nothing due, or a future date). */
  value: number | null;
  /** 0 = nothing checked, 1-4 = increasing share; null = neutral. */
  level: 0 | 1 | 2 | 3 | 4 | null;
  future: boolean;
}

export function heatLevel(value: number | null): HeatCell["level"] {
  if (value === null) return null;
  return value <= 0 ? 0 : (Math.min(4, Math.ceil(value * 4)) as 1 | 2 | 3 | 4);
}

/** GitHub-style columns of 7 days (Sunday first), the last column holding today's week. Cells after today are neutral. */
export function heatmapWeeks(s: DailySnapshot, today: string, weeks = 53): HeatCell[][] {
  const start = addDays(today, -weekdayOf(today) - (weeks - 1) * 7);
  const out: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, w * 7 + d);
      const future = date > today;
      const value = future ? null : heatmapValue(s, date, today);
      col.push({ date, value, level: heatLevel(value), future });
    }
    out.push(col);
  }
  return out;
}

export interface GoalStatRow { id: string; name: string; mapTitle: string; /** Null for a Date schedule: it has no Streak. */ streak: Streaks | null; rate: Rate }

/** Every goal that is Daily now (top-level or nested), with its current Streak and all-time rate. */
export function goalStatRows(s: DailySnapshot, maps: readonly Map[], today: string): GoalStatRow[] {
  const titles = new globalThis.Map(maps.map((m) => [m.id, m]));
  const rows: GoalStatRow[] = [];
  for (const g of s.goals) {
    if (!isDailyNow(s.schedule, g.id)) continue;
    const map = titles.get(g.mapId);
    rows.push({
      id: g.id,
      name: g.text || (map && g.id === map.rootGoalId ? map.title : "Untitled goal"),
      mapTitle: map?.title ?? "",
      streak: streakOrNull(s, g.id, today),
      rate: completionRate(s, g.id, "all", today),
    });
  }
  return rows.sort((a, b) => a.mapTitle.localeCompare(b.mapTitle) || a.name.localeCompare(b.name));
}

export const percent = (r: Rate): string => (r.rate === null ? "–" : `${Math.round(r.rate * 100)}%`);
