import Dexie, { type Table } from "dexie";
import { todayLocal } from "../domain/due";
import { dateKey } from "../domain/dates";
import type { DailyCheck, Goal, Map, RemovedItem, ScheduleChange } from "../domain/types";
import type { DatabaseSnapshot } from "./backup";
import type { Repository } from "./repository";

export class HaradaDB extends Dexie {
  maps!: Table<Map, string>;
  goals!: Table<Goal, string>;
  schedule!: Table<ScheduleChange, [string, string]>;
  dailyChecks!: Table<DailyCheck, [string, string]>;
  removedItems!: Table<RemovedItem, string>;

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
    // v2 (M2): additive. Goals gain optional pinned/collapsed; same indexes.
    this.version(2)
      .stores({})
      .upgrade((tx) =>
        tx.table("goals").toCollection().modify((g) => {
          if (g.pinned === undefined) g.pinned = false;
          if (g.collapsed === undefined) g.collapsed = false;
        }),
      );
    // v3 (Daily goals): the legacy routines and their checks are dropped with no migration.
    this.version(3).stores({
      routines: null,
      checks: null,
      schedule: "[goalId+from], goalId",
      dailyChecks: "[goalId+date], goalId",
      removedItems: "goalId, parentId",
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
  async saveMapWithGoals(map: Map, goals: Goal[]) {
    await this.db.transaction("rw", this.db.maps, this.db.goals, async () => {
      await this.db.maps.put(map);
      await this.db.goals.bulkPut(goals);
    });
  }
  async deleteMap(id: string) {
    await this.db.transaction("rw", this.dailyTables, async () => {
      const goalIds = await this.db.goals.where("mapId").equals(id).primaryKeys();
      await this.removeGoalData(goalIds, false);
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
    await this.db.transaction("rw", this.dailyTables, () => this.removeGoalData(ids, true));
  }

  listSchedule(goalId?: string) {
    return goalId === undefined
      ? this.db.schedule.toArray()
      : this.db.schedule.where("goalId").equals(goalId).sortBy("from");
  }
  async saveScheduleChange(change: ScheduleChange) {
    await this.db.schedule.put(change);
  }

  listDailyChecks(goalId?: string) {
    return goalId === undefined
      ? this.db.dailyChecks.toArray()
      : this.db.dailyChecks.where("goalId").equals(goalId).toArray();
  }
  async addDailyCheck(check: DailyCheck) {
    await this.db.dailyChecks.put(check);
  }
  async removeDailyCheck(goalId: string, date: string) {
    await this.db.dailyChecks.delete([goalId, date]);
  }

  listRemovedItems() {
    return this.db.removedItems.toArray();
  }

  private get dailyTables() {
    return [this.db.maps, this.db.goals, this.db.schedule, this.db.dailyChecks, this.db.removedItems];
  }

  async exportAll(): Promise<DatabaseSnapshot> {
    return this.db.transaction("r", this.dailyTables, async () => ({
      maps: await this.db.maps.toArray(),
      goals: await this.db.goals.toArray(),
      schedule: await this.db.schedule.toArray(),
      checks: await this.db.dailyChecks.toArray(),
      removed: await this.db.removedItems.toArray(),
    }));
  }
  async replaceAll(s: DatabaseSnapshot) {
    await this.db.transaction("rw", this.dailyTables, async () => {
      await Promise.all(this.dailyTables.map((t) => t.clear()));
      await this.db.maps.bulkAdd(s.maps);
      await this.db.goals.bulkAdd(s.goals);
      await this.db.schedule.bulkAdd(s.schedule);
      await this.db.dailyChecks.bulkAdd(s.checks);
      await this.db.removedItems.bulkAdd(s.removed);
    });
  }

  /**
   * Deletes goals and the Daily data that belongs to them. Must run inside a transaction
   * covering all tables. `record` writes a RemovedItem for deleted items of a surviving
   * Daily goal (not needed when a whole map goes).
   */
  private async removeGoalData(goalIds: string[], record: boolean) {
    const gone = new Set(goalIds);
    const goals = (await this.db.goals.bulkGet(goalIds)).filter((g): g is Goal => !!g);
    const scheduled = new Set(await this.db.schedule.orderBy("goalId").uniqueKeys() as string[]);
    const dailyGone = goalIds.filter((id) => scheduled.has(id));
    if (record) {
      const today = todayLocal(new Date());
      const records: RemovedItem[] = goals
        .filter((g) => g.parentId !== null && scheduled.has(g.parentId) && !gone.has(g.parentId))
        .map((g) => ({
          goalId: g.id, parentId: g.parentId!, text: g.text,
          createdDate: dateKey(new Date(g.createdAt)), removedDate: today,
        }));
      await this.db.removedItems.bulkPut(records);
    }
    // Items (live or removed) of the Daily goals going away lose their checks and records too.
    const itemIds = new Set<string>(dailyGone);
    for (const g of await this.db.goals.where("parentId").anyOf(dailyGone).toArray()) itemIds.add(g.id);
    const recs = await this.db.removedItems.where("parentId").anyOf(dailyGone).toArray();
    for (const r of recs) itemIds.add(r.goalId);
    await this.db.removedItems.bulkDelete(recs.map((r) => r.goalId));
    await this.db.dailyChecks.where("goalId").anyOf([...itemIds]).delete();
    await this.db.schedule.where("goalId").anyOf(dailyGone).delete();
    await this.db.goals.bulkDelete(goalIds);
  }
}
