import { todayLocal } from "./due";
import type { Routine, RoutineCheck } from "./types";

export const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Local calendar date key (YYYY-MM-DD) of a Date. */
export const dateKey = (d: Date): string => todayLocal(d);

/** Local Date (midnight) for a YYYY-MM-DD key. */
export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Weekday 0 (Sunday) to 6 for a date key or Date, in local time. */
export function weekdayOf(date: string | Date): number {
  return (typeof date === "string" ? parseDateKey(date) : date).getDay();
}

/** Calendar-day arithmetic that is safe across DST changes. */
export function addDays(key: string, n: number): string {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

/** Milliseconds from `now` to the next local midnight. */
export function msUntilNextMidnight(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

export function normalizeWeekdays(days: number[]): number[] {
  return [...new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
}

export function isDaily(routine: Pick<Routine, "weekdays">): boolean {
  return normalizeWeekdays(routine.weekdays).length === 7;
}

export function isScheduledOn(routine: Pick<Routine, "weekdays">, date: string | Date): boolean {
  return routine.weekdays.includes(weekdayOf(date));
}

export function formatSchedule(routine: Pick<Routine, "weekdays">): string {
  if (isDaily(routine)) return "Daily";
  const days = normalizeWeekdays(routine.weekdays);
  return days.length === 0 ? "No days" : days.map((d) => WEEKDAY_SHORT[d]).join(", ");
}

/**
 * Consecutive scheduled days checked, counting back from `today`. An unchecked
 * today does not break a streak through the previous scheduled day; unscheduled
 * days are skipped.
 */
export function routineStreak(routine: Routine, checks: RoutineCheck[], today: string): number {
  const done = new Set<string>();
  let earliest = "";
  for (const c of checks) {
    if (c.routineId !== routine.id || c.date > today) continue;
    done.add(c.date);
    if (!earliest || c.date < earliest) earliest = c.date;
  }
  if (done.size === 0 || normalizeWeekdays(routine.weekdays).length === 0) return 0;
  let streak = 0;
  for (let day = today; day >= earliest; day = addDays(day, -1)) {
    if (!isScheduledOn(routine, day)) continue;
    if (done.has(day)) streak++;
    else if (day !== today) break;
  }
  return streak;
}

/** Toggle one check-off. Returns the new list and which write the caller must persist. */
export function toggleCheck(
  checks: RoutineCheck[], routineId: string, date: string,
): { checks: RoutineCheck[]; action: "add" | "remove" } {
  const has = checks.some((c) => c.routineId === routineId && c.date === date);
  return has
    ? { checks: checks.filter((c) => !(c.routineId === routineId && c.date === date)), action: "remove" }
    : { checks: [...checks, { routineId, date }], action: "add" };
}

export function isChecked(checks: RoutineCheck[], routineId: string, date: string): boolean {
  return checks.some((c) => c.routineId === routineId && c.date === date);
}
