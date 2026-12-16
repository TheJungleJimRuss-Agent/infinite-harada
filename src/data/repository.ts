import type { DatabaseSnapshot } from "./backup";
import type { Goal, Map, Routine, RoutineCheck } from "../domain/types";

/** Storage boundary. Callers depend only on this; Dexie is one implementation. */
export interface Repository {
  // Maps
  listMaps(): Promise<Map[]>;
  getMap(id: string): Promise<Map | undefined>;
  saveMap(map: Map): Promise<void>;
  /** Deletes the map and all its goals, routines and checks. */
  deleteMap(id: string): Promise<void>;

  // Goals
  listGoals(mapId: string): Promise<Goal[]>;
  getGoal(id: string): Promise<Goal | undefined>;
  saveGoal(goal: Goal): Promise<void>;
  saveGoals(goals: Goal[]): Promise<void>;
  /** Deletes the given goals plus their routines and checks. */
  deleteGoals(ids: string[]): Promise<void>;

  // Routines
  listRoutines(goalId?: string): Promise<Routine[]>;
  saveRoutine(routine: Routine): Promise<void>;
  deleteRoutine(id: string): Promise<void>;

  // Routine checks
  listChecks(routineId?: string): Promise<RoutineCheck[]>;
  addCheck(check: RoutineCheck): Promise<void>;
  removeCheck(routineId: string, date: string): Promise<void>;

  // Whole-database backup
  exportAll(): Promise<DatabaseSnapshot>;
  /** Replaces every table with the snapshot in one transaction; all-or-nothing. */
  replaceAll(snapshot: DatabaseSnapshot): Promise<void>;
}
