import type { Goal, Map, Routine, RoutineCheck } from "../domain/types";
import type { Repository } from "./repository";

export const BACKUP_VERSION = 1;

/** Every table of the database, as plain arrays. */
export interface DatabaseSnapshot {
  maps: Map[];
  goals: Goal[];
  routines: Routine[];
  routineChecks: RoutineCheck[];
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

/** Pure check of an already-parsed JSON value. Never touches storage. */
export function validateBackup(input: unknown): ValidationResult {
  if (!isRec(input)) return fail("This is not an InfiniteHarada backup file.");
  if (input.version !== BACKUP_VERSION) {
    return fail(input.version === undefined ? "The file has no version." : `Unsupported backup version ${String(input.version)} (expected ${BACKUP_VERSION}).`);
  }
  if (!isStr(input.exportedAt) || Number.isNaN(Date.parse(input.exportedAt))) return fail('The file has no valid "exportedAt".');

  const err =
    checkRows("maps", input.maps, (r) =>
      isStr(r.id) && isStr(r.title) && (r.mode === "mandala" || r.mode === "freeform") && isStr(r.rootGoalId) && isNum(r.createdAt) && isNum(r.updatedAt),
      (r) => String(r.id)) ??
    checkRows("goals", input.goals, (r) =>
      isStr(r.id) && isStr(r.mapId) && (r.parentId === null || isStr(r.parentId)) && isStr(r.text) &&
      isNum(r.slot) && isNum(r.x) && isNum(r.y) && typeof r.done === "boolean" && isStr(r.notes) &&
      optStr(r.dueDate) && optStr(r.color) && isNum(r.createdAt) && isNum(r.updatedAt),
      (r) => String(r.id)) ??
    checkRows("routines", input.routines, (r) =>
      isStr(r.id) && isStr(r.goalId) && isStr(r.text) &&
      Array.isArray(r.weekdays) && r.weekdays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) &&
      isNum(r.createdAt) && isNum(r.updatedAt),
      (r) => String(r.id)) ??
    checkRows("routineChecks", input.routineChecks, (r) => isStr(r.routineId) && isStr(r.date), (r) => `${String(r.routineId)}|${String(r.date)}`);
  if (err) return fail(err);

  return {
    ok: true,
    snapshot: {
      maps: input.maps as Map[],
      goals: input.goals as Goal[],
      routines: input.routines as Routine[],
      routineChecks: input.routineChecks as RoutineCheck[],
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
