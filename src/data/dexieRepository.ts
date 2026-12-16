import Dexie, { type Table } from "dexie";
import type { Goal, Map, Routine, RoutineCheck } from "../domain/types";
import type { DatabaseSnapshot } from "./backup";
import type { Repository } from "./repository";

export class HaradaDB extends Dexie {
  maps!: Table<Map, string>;
  goals!: Table<Goal, string>;
  routines!: Table<Routine, string>;
  checks!: Table<RoutineCheck, [string, string]>;

  constructor(name = "infinite-harada") {
    super(name);
    // Migration structure: add one `this.version(n).stores({...}).upgrade(tx => ...)`
    // block per schema change. Never edit an existing version block.
    this.version(1).stores({
      maps: "id, updatedAt",
      goals: "id, mapId, parentId, [mapId+parentId]",
      routines: "id, goalId",
      checks: "[routineId+date], routineId, date",
    });
  }
}

export class DexieRepository implements Repository {
  constructor(private readonly db: HaradaDB = new HaradaDB()) {}

  listMaps() {
    return this.db.maps.orderBy("updatedAt").reverse().toArray();
  }
  getMap(id: string) {
    return this.db.maps.get(id);
  }
  async saveMap(map: Map) {
    await this.db.maps.put(map);
  }
  async deleteMap(id: string) {
    await this.db.transaction("rw", this.db.maps, this.db.goals, this.db.routines, this.db.checks, async () => {
      const goalIds = await this.db.goals.where("mapId").equals(id).primaryKeys();
      await this.removeGoalData(goalIds);
      await this.db.maps.delete(id);
    });
  }

  listGoals(mapId: string) {
    return this.db.goals.where("mapId").equals(mapId).toArray();
  }
  getGoal(id: string) {
    return this.db.goals.get(id);
  }
  async saveGoal(goal: Goal) {
    await this.db.goals.put(goal);
  }
  async saveGoals(goals: Goal[]) {
    await this.db.goals.bulkPut(goals);
  }
  async deleteGoals(ids: string[]) {
    await this.db.transaction("rw", this.db.goals, this.db.routines, this.db.checks, () =>
      this.removeGoalData(ids),
    );
  }

  listRoutines(goalId?: string) {
    return goalId === undefined
      ? this.db.routines.toArray()
      : this.db.routines.where("goalId").equals(goalId).toArray();
  }
  async saveRoutine(routine: Routine) {
    await this.db.routines.put(routine);
  }
  async deleteRoutine(id: string) {
    await this.db.transaction("rw", this.db.routines, this.db.checks, async () => {
      await this.db.checks.where("routineId").equals(id).delete();
      await this.db.routines.delete(id);
    });
  }

  listChecks(routineId?: string) {
    return routineId === undefined
      ? this.db.checks.toArray()
      : this.db.checks.where("routineId").equals(routineId).toArray();
  }
  async addCheck(check: RoutineCheck) {
    await this.db.checks.put(check);
  }
  async removeCheck(routineId: string, date: string) {
    await this.db.checks.delete([routineId, date]);
  }

  async exportAll(): Promise<DatabaseSnapshot> {
    return this.db.transaction("r", this.db.maps, this.db.goals, this.db.routines, this.db.checks, async () => ({
      maps: await this.db.maps.toArray(),
      goals: await this.db.goals.toArray(),
      routines: await this.db.routines.toArray(),
      routineChecks: await this.db.checks.toArray(),
    }));
  }
  async replaceAll(s: DatabaseSnapshot) {
    await this.db.transaction("rw", this.db.maps, this.db.goals, this.db.routines, this.db.checks, async () => {
      await Promise.all([this.db.maps.clear(), this.db.goals.clear(), this.db.routines.clear(), this.db.checks.clear()]);
      await this.db.maps.bulkAdd(s.maps);
      await this.db.goals.bulkAdd(s.goals);
      await this.db.routines.bulkAdd(s.routines);
      await this.db.checks.bulkAdd(s.routineChecks);
    });
  }

  /** Must run inside a transaction covering goals, routines and checks. */
  private async removeGoalData(goalIds: string[]) {
    const routineIds = await this.db.routines.where("goalId").anyOf(goalIds).primaryKeys();
    await this.db.checks.where("routineId").anyOf(routineIds).delete();
    await this.db.routines.bulkDelete(routineIds);
    await this.db.goals.bulkDelete(goalIds);
  }
}
