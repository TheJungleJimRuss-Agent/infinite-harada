import type { DatabaseSnapshot } from "./backup";
import type { DailyCheck, Goal, Map, RemovedItem, ScheduleChange } from "../domain/types";

/** Storage boundary. Callers depend only on this; Dexie is one implementation. */
export interface Repository {
  // Maps
  listMaps(): Promise<Map[]>;
  getMap(id: string): Promise<Map | undefined>;
  saveMap(map: Map): Promise<void>;
  /** Saves the map and the given goals in one atomic write (Conversion and its Undo). */
  saveMapWithGoals(map: Map, goals: Goal[]): Promise<void>;
  /** Deletes the map and all its goals and their Daily data. */
  deleteMap(id: string): Promise<void>;

  // Goals
  listGoals(mapId: string): Promise<Goal[]>;
  getGoal(id: string): Promise<Goal | undefined>;
  saveGoal(goal: Goal): Promise<void>;
  saveGoals(goals: Goal[]): Promise<void>;
  /** Deletes the given goals plus their Daily data. A deleted item of a Daily goal (or former Daily goal) leaves a
   * RemovedItem; deleting a Daily goal erases its Schedule log, Checks and records. */
  deleteGoals(ids: string[]): Promise<void>;

  // Daily goals
  listSchedule(goalId?: string): Promise<ScheduleChange[]>;
  /** A change on the same date for the same goal replaces the previous one. */
  saveScheduleChange(change: ScheduleChange): Promise<void>;
  listDailyChecks(goalId?: string): Promise<DailyCheck[]>;
  addDailyCheck(check: DailyCheck): Promise<void>;
  removeDailyCheck(goalId: string, date: string): Promise<void>;
  listRemovedItems(): Promise<RemovedItem[]>;

  // Whole-database backup
  exportAll(): Promise<DatabaseSnapshot>;
  /** Replaces every table with the snapshot in one transaction; all-or-nothing. */
  replaceAll(snapshot: DatabaseSnapshot): Promise<void>;
}
