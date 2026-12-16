import { addDays, dateKey, parseDateKey, weekdayOf } from "./dates";
import { canEditCheck, checklist, dayStatus, isDue, type DailySnapshot, type DayStatus } from "./daily";

/** "YYYY-MM" of a date key. */
export const monthOf = (date: string): string => date.slice(0, 7);

/** "December 2026" for a "YYYY-MM" month. */
export const monthTitle = (m: string): string => new Date(m + "-01T00:00:00").toLocaleDateString(undefined, { month: "long", year: "numeric" });

/** The month `n` months from `month` ("YYYY-MM"). */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  return dateKey(new Date(y, m - 1 + n, 1)).slice(0, 7);
}

/** Weeks (Sunday first) covering a month; days outside the month are null. */
export function monthGrid(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const lead = weekdayOf(first);
  const days = new Date(parseDateKey(first).getFullYear(), parseDateKey(first).getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [...Array<null>(lead).fill(null)];
  for (let d = 0; d < days; d++) cells.push(addDays(first, d));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** What a calendar day is for one Daily goal. */
export type CalendarState = DayStatus | "notdue" | "future";

export function calendarState(s: DailySnapshot, goalId: string, date: string, today: string): CalendarState {
  if (date > today) return "future";
  const st = dayStatus(s, goalId, date, today);
  if (st !== "none") return st;
  return isDue(s, goalId, date) ? "none" : "notdue";
}

/** Why a day cannot be edited; null = editable (past or today, due, has a requirement). */
export function lockReason(s: DailySnapshot, goalId: string, date: string, today: string): string | null {
  if (date > today) return "Future days cannot be edited.";
  if (!isDue(s, goalId, date)) return "Not due on this day, so there is nothing to edit.";
  const items = checklist(s, goalId, date);
  if (items.length === 0) return "Nothing was required on this day.";
  return items.some((i) => canEditCheck(s, goalId, i.id, date, today)) ? null : "Everything on this day is derived from nested Daily goals; open them to edit.";
}
