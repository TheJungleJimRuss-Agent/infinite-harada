import { todayLocal } from "./due";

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
