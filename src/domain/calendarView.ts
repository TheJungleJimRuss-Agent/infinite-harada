import { dayProgress, dayStatus, isDue, scheduleAt, type DailySnapshot, type DayStatus, type Progress } from "./daily";
import { isOverdue } from "./due";
import type { Goal } from "./types";

/** A Goal whose due date is this day; completed with its normal done state. */
export interface DueEntry { kind: "due"; goal: Goal; done: boolean; overdue: boolean }
/** A top-level Goal on a Date schedule that includes this day. */
export interface ScheduledEntry { kind: "scheduled"; goal: Goal; status: DayStatus; progress: Progress }
export type CalendarEntry = DueEntry | ScheduledEntry;

/** overdue = a missed date or an unfinished due date in the past; open = still to do; done = everything finished. */
export interface DayMarker { count: number; state: "overdue" | "open" | "done" }

const isDailyOn = (s: DailySnapshot, goalId: string | null, date: string) =>
  goalId !== null && scheduleAt(s.schedule, goalId, date)?.weekdays != null;

/** Everything the Calendar shows for one day. Weekday-repeating Daily goals are not included. */
export function entriesOn(s: DailySnapshot, date: string, today: string): CalendarEntry[] {
  const out: CalendarEntry[] = [];
  for (const g of s.goals) {
    if (g.dueDate === date && !isDailyOn(s, g.parentId, date)) { // under a Daily goal, its Checks replace done
      out.push({ kind: "due", goal: g, done: g.done, overdue: isOverdue(g.dueDate, g.done, today) });
    }
  }
  for (const id of new Set(s.schedule.map((c) => c.goalId))) {
    const g = s.goals.find((x) => x.id === id);
    const entry = scheduleAt(s.schedule, id, date);
    if (!g || !entry?.dates || !isDue(s, id, date) || isDailyOn(s, g.parentId, date)) continue;
    const progress = dayProgress(s, id, date);
    if (progress.total > 0) out.push({ kind: "scheduled", goal: g, status: dayStatus(s, id, date, today), progress });
  }
  return out.sort((a, b) => a.goal.text.localeCompare(b.goal.text));
}

/** Summary of a day for the month grid; null when nothing is due or scheduled. */
export function dayMarker(s: DailySnapshot, date: string, today: string): DayMarker | null {
  const entries = entriesOn(s, date, today);
  if (entries.length === 0) return null;
  const finished = (e: CalendarEntry) => (e.kind === "due" ? e.done : e.status === "complete");
  const late = (e: CalendarEntry) => (e.kind === "due" ? e.overdue : e.status === "missed");
  const state = entries.some(late) ? "overdue" : entries.every(finished) ? "done" : "open";
  return { count: entries.length, state };
}
