const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Local calendar date as YYYY-MM-DD. */
export function todayLocal(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** True for a real calendar date in YYYY-MM-DD form. */
export function isValidDueDate(s: string | undefined): s is string {
  if (!s) return false;
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

/** Overdue = due strictly before today (local) and not done. `today` is YYYY-MM-DD. */
export function isOverdue(dueDate: string | undefined, done: boolean, today: string): boolean {
  if (done || !isValidDueDate(dueDate)) return false;
  return dueDate < today;
}

/** Human-readable date for a date-only string (no timezone shift). */
export function formatDue(dueDate: string, locale?: string): string {
  if (!isValidDueDate(dueDate)) return dueDate;
  const [y, m, d] = dueDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
}
