import { addDays, dateKey, weekdayOf } from "./dates";
import type { DailyCheck, Goal, RemovedItem, ScheduleChange } from "./types";

/** Everything the Daily goal logic needs, as plain data. */
export interface DailySnapshot {
  goals: readonly Goal[];
  schedule: readonly ScheduleChange[];
  checks: readonly DailyCheck[];
  removed: readonly RemovedItem[];
}

export interface ChecklistItem {
  id: string;
  text: string;
  /** goal = ordinary child, nested = Daily child (derived), self = childless Daily goal */
  kind: "goal" | "nested" | "self";
  /** the child has since been deleted */
  removed: boolean;
}

/** complete / missed need a requirement; pending = today unfinished; none = nothing required. */
export type DayStatus = "complete" | "missed" | "pending" | "none";
export interface Progress { checked: number; total: number }
export interface Streaks { current: number; best: number }
export interface Rate { complete: number; required: number; rate: number | null }
export interface BreakdownRow { id: string; text: string; removed: boolean; required: number; checked: number; missed: number }

const checkIndex = new WeakMap<readonly DailyCheck[], Set<string>>();
const key = (id: string, date: string) => `${id}|${date}`;
function checkSet(checks: readonly DailyCheck[]): Set<string> {
  let set = checkIndex.get(checks);
  if (!set) {
    set = new Set(checks.map((c) => key(c.goalId, c.date)));
    checkIndex.set(checks, set);
  }
  return set;
}

const createdDate = (g: Goal) => dateKey(new Date(g.createdAt));

/** The Schedule entry in effect on a date: latest `from` on or before it; later entries win ties. */
export function scheduleAt(log: readonly ScheduleChange[], goalId: string, date: string): ScheduleChange | undefined {
  let best: ScheduleChange | undefined;
  for (const c of log) {
    if (c.goalId === goalId && c.from <= date && (!best || c.from >= best.from)) best = c;
  }
  return best;
}

/** A goal is Daily now when its latest entry is not "off". */
export function isDailyNow(log: readonly ScheduleChange[], goalId: string): boolean {
  let latest: ScheduleChange | undefined;
  for (const c of log) if (c.goalId === goalId && (!latest || c.from >= latest.from)) latest = c;
  return !!latest && latest.weekdays !== null;
}

/** Whether a Schedule entry is a Date schedule. */
export const isDateSchedule = (c: ScheduleChange | undefined): boolean => !!c && c.weekdays !== null && !!c.dates;

/** The Streaks of a goal, or null when its Schedule now is a Date schedule (no Streak). */
export function streakOrNull(s: DailySnapshot, goalId: string, today: string): Streaks | null {
  return isDateSchedule(scheduleAt(s.schedule, goalId, today)) ? null : streaks(s, goalId, today);
}

/**
 * Schedule entries that make a Date schedule's picked dates due, including past ones.
 * Reuses the `from` of the existing Date entry (so it is replaced, and removed dates stop
 * being due); adds an earlier entry when a picked date precedes that `from`.
 */
export function dateScheduleChanges(goalId: string, today: string, last: ScheduleChange | undefined, dates: readonly string[]): ScheduleChange[] {
  const base = isDateSchedule(last) ? last!.from : today;
  const earliest = [...dates].sort()[0];
  const entry = (from: string): ScheduleChange => ({ goalId, from, weekdays: [], dates: [...dates] });
  return earliest && earliest < base ? [entry(base), entry(earliest)] : [entry(base)];
}

export function isDue(s: Pick<DailySnapshot, "schedule">, goalId: string, date: string): boolean {
  const entry = scheduleAt(s.schedule, goalId, date);
  if (!entry || entry.weekdays === null) return false;
  return entry.dates ? entry.dates.includes(date) : entry.weekdays.includes(weekdayOf(date));
}

/** Direct children that existed on `date` (current and deleted), in display order. */
function childrenOn(s: DailySnapshot, goalId: string, date: string): { id: string; text: string; removed: boolean }[] {
  const live = s.goals
    .filter((g) => g.parentId === goalId && createdDate(g) <= date)
    .sort((a, b) => a.slot - b.slot)
    .map((g) => ({ id: g.id, text: g.text, removed: false }));
  const gone = s.removed
    .filter((r) => r.parentId === goalId && r.createdDate <= date && date < r.removedDate)
    .map((r) => ({ id: r.goalId, text: r.text, removed: true }));
  return [...live, ...gone];
}

/** The Checklist of a Daily goal on a date; empty when not due or nothing is required. */
export function checklist(s: DailySnapshot, goalId: string, date: string): ChecklistItem[] {
  if (!isDue(s, goalId, date)) return [];
  const kids = childrenOn(s, goalId, date);
  if (kids.length === 0) {
    const self = s.goals.find((g) => g.id === goalId);
    return [{ id: goalId, text: self?.text ?? "", kind: "self", removed: false }];
  }
  const items: ChecklistItem[] = [];
  for (const k of kids) {
    const nested = !k.removed && scheduleAt(s.schedule, k.id, date)?.weekdays != null;
    if (!nested) items.push({ ...k, kind: "goal" });
    else if (checklist(s, k.id, date).length > 0) items.push({ ...k, kind: "nested" });
  }
  return items;
}

/** Whether a Checklist item is checked on a date; nested Daily goals are derived from their own Checklist. */
export function isItemChecked(s: DailySnapshot, item: ChecklistItem, date: string): boolean {
  if (item.kind === "nested") {
    const p = dayProgress(s, item.id, date);
    return p.total > 0 && p.checked === p.total;
  }
  return checkSet(s.checks).has(key(item.id, date));
}

/** Checked of required items on a date (nested Daily goals count as one item). */
export function dayProgress(s: DailySnapshot, goalId: string, date: string): Progress {
  const items = checklist(s, goalId, date);
  return { checked: items.filter((i) => isItemChecked(s, i, date)).length, total: items.length };
}

function statusOf(p: Progress, date: string, today: string): DayStatus {
  if (date > today || p.total === 0) return "none";
  if (p.checked === p.total) return "complete";
  return date === today ? "pending" : "missed";
}

export function dayStatus(s: DailySnapshot, goalId: string, date: string, today: string): DayStatus {
  return statusOf(dayProgress(s, goalId, date), date, today);
}

/** Daily goals that are not part of an outer Daily goal's Checklist on that date. */
function topLevelOn(s: DailySnapshot, date: string): string[] {
  const ids = [...new Set(s.schedule.map((c) => c.goalId))];
  return ids.filter((id) => {
    if (!isDue(s, id, date)) return false;
    const parent = s.goals.find((g) => g.id === id)?.parentId;
    return !(parent && scheduleAt(s.schedule, parent, date)?.weekdays != null);
  });
}

export function overallDayStatus(s: DailySnapshot, date: string, today: string): DayStatus {
  if (date > today) return "none";
  let required = 0;
  let missed = false;
  let pending = false;
  for (const id of topLevelOn(s, date)) {
    const st = dayStatus(s, id, date, today);
    if (st === "none") continue;
    required++;
    if (st === "missed") missed = true;
    if (st === "pending") pending = true;
  }
  if (required === 0) return "none";
  return missed ? "missed" : pending ? "pending" : "complete";
}

const earliest = (s: DailySnapshot, goalId?: string) =>
  s.schedule.reduce<string | null>((m, c) => (goalId && c.goalId !== goalId ? m : m === null || c.from < m ? c.from : m), null);

function runStreaks(start: string | null, today: string, status: (d: string) => DayStatus): Streaks {
  let run = 0;
  let best = 0;
  if (start === null) return { current: 0, best: 0 };
  for (let d = start; d <= today; d = addDays(d, 1)) {
    const st = status(d);
    if (st === "complete") best = Math.max(best, ++run);
    else if (st === "missed") run = 0;
  }
  return { current: run, best };
}

export function streaks(s: DailySnapshot, goalId: string, today: string): Streaks {
  return runStreaks(earliest(s, goalId), today, (d) => dayStatus(s, goalId, d, today));
}

export function overallStreaks(s: DailySnapshot, today: string): Streaks {
  return runStreaks(earliest(s), today, (d) => overallDayStatus(s, d, today));
}

/** Completion rate over the last `window` days ending today (or all time); `goalId` null = overall. */
export function completionRate(
  s: DailySnapshot, goalId: string | null, window: 7 | 30 | "all", today: string,
): Rate {
  const first = earliest(s, goalId ?? undefined);
  if (first === null) return { complete: 0, required: 0, rate: null };
  const windowStart = window === "all" ? first : addDays(today, -(window - 1));
  let complete = 0;
  let required = 0;
  for (let d = windowStart < first ? first : windowStart; d <= today; d = addDays(d, 1)) {
    const st = goalId ? dayStatus(s, goalId, d, today) : overallDayStatus(s, d, today);
    if (st === "complete") { complete++; required++; } else if (st === "missed") required++;
  }
  return { complete, required, rate: required === 0 ? null : complete / required };
}

/** Share of required items checked on a date (0-1); null = neutral (nothing required, or a future date). */
export function heatmapValue(s: DailySnapshot, date: string, today: string, goalId?: string): number | null {
  if (date > today) return null;
  let checked = 0;
  let total = 0;
  for (const id of goalId ? [goalId] : topLevelOn(s, date)) {
    const p = dayProgress(s, id, date);
    checked += p.checked;
    total += p.total;
  }
  return total === 0 ? null : checked / total;
}

/** Whether a Check may be toggled: a direct (non-derived) item of the goal's Checklist, on a date up to today. */
export function canEditCheck(s: DailySnapshot, goalId: string, itemId: string, date: string, today: string): boolean {
  if (date > today) return false;
  return checklist(s, goalId, date).some((i) => i.id === itemId && i.kind !== "nested");
}

/** Per-item history for one Daily goal. Today counts only once checked. */
export function breakdown(s: DailySnapshot, goalId: string, today: string): BreakdownRow[] {
  const rows = new Map<string, BreakdownRow>();
  const first = earliest(s, goalId);
  if (first === null) return [];
  for (let d = first; d <= today; d = addDays(d, 1)) {
    for (const item of checklist(s, goalId, d)) {
      const checked = isItemChecked(s, item, d);
      if (d === today && !checked) continue;
      const row = rows.get(item.id) ?? { id: item.id, text: item.text, removed: item.removed, required: 0, checked: 0, missed: 0 };
      row.text = item.text;
      row.removed = item.removed;
      row.required++;
      if (checked) row.checked++;
      else row.missed++;
      rows.set(item.id, row);
    }
  }
  return [...rows.values()];
}
