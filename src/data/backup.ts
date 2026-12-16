import type { DailyCheck, Goal, Map, RemovedItem, ScheduleChange } from "../domain/types";
import type { Repository } from "./repository";

export const BACKUP_VERSION = 4;
/** Version 4 adds Date schedule entries (`dates` on a Schedule entry). */
/** First version that carries Daily goal data; older files may hold legacy routines, which are ignored. */
const DAILY_VERSION = 3;
/** Oldest backup version that still imports. */
const MIN_BACKUP_VERSION = 1;

/** Every table of the database, as plain arrays. */
export interface DatabaseSnapshot {
  maps: Map[];
  goals: Goal[];
  schedule: ScheduleChange[];
  checks: DailyCheck[];
  removed: RemovedItem[];
}

export interface BackupFile extends DatabaseSnapshot {
  version: number;
  exportedAt: string;
}

export type ValidationResult = { ok: true; snapshot: DatabaseSnapshot } | { ok: false; error: string };

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const optBool = (v: unknown) => v === undefined || typeof v === "boolean";
const optStr = (v: unknown) => v === undefined || isStr(v);

const fail = (error: string): ValidationResult => ({ ok: false, error });

function checkRows(name: string, rows: unknown, check: (r: Rec) => boolean, key: (r: Rec) => string): string | null {
  if (!Array.isArray(rows)) return `"${name}" is missing or not a list.`;
  const seen = new Set<string>();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!isRec(r) || !check(r)) return `"${name}" entry ${i + 1} is malformed.`;
    const k = key(r);
    if (seen.has(k)) return `"${name}" contains a duplicate entry (${k}).`;
    seen.add(k);
  }
  return null;
}

const isDate = (v: unknown) => isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);

function dailyError(input: Rec): string | null {
  return (
    checkRows("schedule", input.schedule, (r) =>
      isStr(r.goalId) && isDate(r.from) &&
      (r.weekdays === null || (Array.isArray(r.weekdays) && r.weekdays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6))) &&
      (r.dates === undefined || (Array.isArray(r.weekdays) && r.weekdays.length === 0 && Array.isArray(r.dates) && r.dates.every(isDate))),
      (r) => `${String(r.goalId)}|${String(r.from)}`) ??
    checkRows("checks", input.checks, (r) => isStr(r.goalId) && isDate(r.date), (r) => `${String(r.goalId)}|${String(r.date)}`) ??
    checkRows("removed", input.removed, (r) =>
      isStr(r.goalId) && isStr(r.parentId) && isStr(r.text) && isDate(r.createdDate) && isDate(r.removedDate),
      (r) => String(r.goalId))
  );
}

/** Pure check of an already-parsed JSON value. Never touches storage. */
export function validateBackup(input: unknown): ValidationResult {
  if (!isRec(input)) return fail("This is not an InfiniteHarada backup file.");
  if (!(typeof input.version === "number" && Number.isInteger(input.version) && input.version >= MIN_BACKUP_VERSION && input.version <= BACKUP_VERSION)) {
    return fail(input.version === undefined ? "The file has no version." : `Unsupported backup version ${String(input.version)} (expected ${BACKUP_VERSION}).`);
  }
  if (!isStr(input.exportedAt) || Number.isNaN(Date.parse(input.exportedAt))) return fail('The file has no valid "exportedAt".');

  const hasDaily = input.version >= DAILY_VERSION;
  const err =
    checkRows("maps", input.maps, (r) =>
      isStr(r.id) && isStr(r.title) && (r.mode === "mandala" || r.mode === "freeform") && isStr(r.rootGoalId) && isNum(r.createdAt) && isNum(r.updatedAt),
      (r) => String(r.id)) ??
    checkRows("goals", input.goals, (r) =>
      isStr(r.id) && isStr(r.mapId) && (r.parentId === null || isStr(r.parentId)) && isStr(r.text) &&
      isNum(r.slot) && isNum(r.x) && isNum(r.y) && typeof r.done === "boolean" && isStr(r.notes) &&
      optStr(r.dueDate) && optStr(r.color) && optBool(r.pinned) && optBool(r.collapsed) && isNum(r.createdAt) && isNum(r.updatedAt),
      (r) => String(r.id)) ??
    (hasDaily ? dailyError(input) : null);
  if (err) return fail(err);

  return {
    ok: true,
    snapshot: {
      maps: input.maps as Map[],
      goals: (input.goals as Goal[]).map((g) => ({ ...g, pinned: g.pinned ?? false, collapsed: g.collapsed ?? false })),
      schedule: hasDaily ? (input.schedule as ScheduleChange[]) : [],
      checks: hasDaily ? (input.checks as DailyCheck[]) : [],
      removed: hasDaily ? (input.removed as RemovedItem[]) : [],
    },
  };
}

export async function buildBackup(repo: Repository): Promise<BackupFile> {
  const snapshot = await repo.exportAll();
  return { version: BACKUP_VERSION, exportedAt: new Date().toISOString(), ...snapshot };
}

export function backupFileName(now = new Date()): string {
  return `infinite-harada-${now.toISOString().slice(0, 10)}.json`;
}

/** Parses text and validates it; JSON syntax errors become a normal rejection. */
export function parseBackup(text: string): ValidationResult {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return fail("The file is not valid JSON."); }
  return validateBackup(data);
}
