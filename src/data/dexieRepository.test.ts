import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DexieRepository, HaradaDB } from "./dexieRepository";
import type { Repository } from "./repository";
import type { Goal, Map } from "../domain/types";

const goal = (id: string, parentId: string | null, slot: number): Goal => ({
  id, mapId: "m1", parentId, text: `goal ${id}`, slot, x: 0, y: 0,
  done: false, notes: "", createdAt: 1, updatedAt: 1,
});
const map: Map = { id: "m1", title: "Life", mode: "mandala", rootGoalId: "root", createdAt: 1, updatedAt: 1 };

let n = 0;
let dbName: string;
beforeEach(() => { dbName = `test-${n++}`; });

describe("DexieRepository", () => {
  it("saves and reloads a Map and Goals through a fresh connection", async () => {
    const repo: Repository = new DexieRepository(new HaradaDB(dbName));
    await repo.saveMap(map);
    await repo.saveGoals([goal("root", null, 0), goal("a", "root", 0), goal("b", "root", 1)]);

    // "Reload": brand-new db instance over the same IndexedDB database.
    const reloaded: Repository = new DexieRepository(new HaradaDB(dbName));
    expect(await reloaded.getMap("m1")).toEqual(map);
    expect((await reloaded.listMaps()).map((m) => m.id)).toEqual(["m1"]);
    const goals = await reloaded.listGoals("m1");
    expect(goals.map((g) => g.id).sort()).toEqual(["a", "b", "root"]);
    expect(await reloaded.getGoal("a")).toMatchObject({ parentId: "root", slot: 0 });
  });

  it("updates a goal in place", async () => {
    const repo = new DexieRepository(new HaradaDB(dbName));
    await repo.saveGoal(goal("a", null, 0));
    await repo.saveGoal({ ...goal("a", null, 0), done: true, updatedAt: 2 });
    expect(await repo.getGoal("a")).toMatchObject({ done: true, updatedAt: 2 });
  });

  it("replaces a same-date Schedule change and keeps different dates", async () => {
    const repo = new DexieRepository(new HaradaDB(dbName));
    await repo.saveScheduleChange({ goalId: "a", from: "2026-01-01", weekdays: [1] });
    await repo.saveScheduleChange({ goalId: "a", from: "2026-01-01", weekdays: [2] });
    await repo.saveScheduleChange({ goalId: "a", from: "2026-01-05", weekdays: null });
    await repo.saveScheduleChange({ goalId: "b", from: "2026-01-01", weekdays: [0] });
    expect(await repo.listSchedule("a")).toEqual([
      { goalId: "a", from: "2026-01-01", weekdays: [2] },
      { goalId: "a", from: "2026-01-05", weekdays: null },
    ]);
    expect(await repo.listSchedule()).toHaveLength(3);
  });

  it("adds checks idempotently and removes them", async () => {
    const repo = new DexieRepository(new HaradaDB(dbName));
    await repo.addDailyCheck({ goalId: "x", date: "2026-01-02" });
    await repo.addDailyCheck({ goalId: "x", date: "2026-01-02" });
    await repo.addDailyCheck({ goalId: "x", date: "2026-01-03" });
    expect(await repo.listDailyChecks("x")).toHaveLength(2);
    await repo.removeDailyCheck("x", "2026-01-02");
    expect(await repo.listDailyChecks()).toEqual([{ goalId: "x", date: "2026-01-03" }]);
  });

  it("deletes a map with its goals and Daily data", async () => {
    const repo = new DexieRepository(new HaradaDB(dbName));
    await repo.saveMap(map);
    await repo.saveGoals([goal("root", null, 0), goal("d", "root", 0), goal("i", "d", 0)]);
    await repo.saveScheduleChange({ goalId: "d", from: "2026-01-01", weekdays: [1] });
    await repo.addDailyCheck({ goalId: "i", date: "2026-01-05" });
    await repo.deleteGoals(["i"]);
    await repo.deleteMap("m1");
    expect(await repo.getMap("m1")).toBeUndefined();
    expect(await repo.listGoals("m1")).toEqual([]);
    expect(await repo.listSchedule()).toEqual([]);
    expect(await repo.listDailyChecks()).toEqual([]);
    expect(await repo.listRemovedItems()).toEqual([]);
  });
});

describe("deleting Goals and Daily history", () => {
  const TODAY = new Date(2026, 5, 10, 12).getTime();
  const created = new Date(2026, 5, 1, 9).getTime(); // 2026-06-01 local
  const withDaily = async () => {
    const repo = new DexieRepository(new HaradaDB(dbName));
    await repo.saveMap(map);
    await repo.saveGoals([
      goal("root", null, 0),
      { ...goal("d", "root", 0), createdAt: created },
      { ...goal("i1", "d", 0), createdAt: created, text: "Stretch" },
      { ...goal("i2", "d", 1), createdAt: created },
      { ...goal("n", "d", 2), createdAt: created },
      { ...goal("ni", "n", 0), createdAt: created },
    ]);
    await repo.saveScheduleChange({ goalId: "d", from: "2026-06-01", weekdays: [0, 1, 2, 3, 4, 5, 6] });
    await repo.saveScheduleChange({ goalId: "n", from: "2026-06-01", weekdays: [1] });
    await repo.addDailyCheck({ goalId: "i1", date: "2026-06-02" });
    await repo.addDailyCheck({ goalId: "i2", date: "2026-06-02" });
    await repo.addDailyCheck({ goalId: "ni", date: "2026-06-02" });
    return repo;
  };
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(TODAY); });
  afterEach(() => vi.useRealTimers());

  it("deleting a checklist item leaves a removed record and keeps its checks", async () => {
    const repo = await withDaily();
    await repo.deleteGoals(["i1"]);
    expect(await repo.listRemovedItems()).toEqual([
      { goalId: "i1", parentId: "d", text: "Stretch", createdDate: "2026-06-01", removedDate: "2026-06-10" },
    ]);
    expect(await repo.listDailyChecks("i1")).toHaveLength(1);
    expect(await repo.getGoal("i1")).toBeUndefined();
  });

  it("deleting a goal whose parent is not Daily writes no record", async () => {
    const repo = await withDaily();
    await repo.deleteGoals(["d", "i1", "i2", "n", "ni"]);
    await repo.saveGoals([goal("p", "root", 5), goal("q", "p", 0)]);
    await repo.deleteGoals(["q"]);
    expect(await repo.listRemovedItems()).toEqual([]);
  });

  it("a parent whose Daily was turned off still counts as was-Daily", async () => {
    const repo = await withDaily();
    await repo.saveScheduleChange({ goalId: "d", from: "2026-06-05", weekdays: null });
    await repo.deleteGoals(["i2"]);
    expect((await repo.listRemovedItems()).map((r) => r.goalId)).toEqual(["i2"]);
  });

  it("deleting a Daily goal erases its schedule, checks and records, including items and nested goals", async () => {
    const repo = await withDaily();
    await repo.deleteGoals(["i1"]); // leaves a record under d
    await repo.deleteGoals(["d", "i2", "n", "ni"]);
    expect(await repo.listSchedule()).toEqual([]);
    expect(await repo.listDailyChecks()).toEqual([]);
    expect(await repo.listRemovedItems()).toEqual([]);
  });

  it("deleting only a nested Daily goal erases its own data but records it under the outer goal", async () => {
    const repo = await withDaily();
    await repo.deleteGoals(["n", "ni"]);
    expect(await repo.listSchedule("n")).toEqual([]);
    expect(await repo.listDailyChecks("ni")).toEqual([]);
    expect((await repo.listRemovedItems()).map((r) => r.goalId)).toEqual(["n"]);
    expect(await repo.listSchedule("d")).toHaveLength(1);
    expect(await repo.listDailyChecks("i1")).toHaveLength(1);
  });
});

describe("saveMapWithGoals (Conversion write)", () => {
  it("writes the map and its goals together, and writing the prior state back restores it exactly", async () => {
    const repo = new DexieRepository(new HaradaDB(dbName));
    const goals = [goal("root", null, 0), goal("a", "root", 3)];
    await repo.saveMap(map);
    await repo.saveGoals(goals);
    await repo.saveMapWithGoals({ ...map, mode: "freeform", updatedAt: 9 }, [{ ...goals[1], slot: 0, pinned: false, updatedAt: 9 }]);
    expect(await repo.getMap("m1")).toMatchObject({ mode: "freeform", updatedAt: 9 });
    expect(await repo.getGoal("a")).toMatchObject({ slot: 0, updatedAt: 9 });
    await repo.saveMapWithGoals(map, [goals[1]]);
    expect(await repo.getMap("m1")).toEqual(map);
    expect(await repo.getGoal("a")).toEqual(goals[1]);
  });

  it("is all-or-nothing: a failing goal write rolls the map back", async () => {
    const repo = new DexieRepository(new HaradaDB(dbName));
    await repo.saveMap(map);
    await repo.saveGoals([goal("a", null, 0)]);
    const bad = { ...goal("a", null, 0), slot: 5, id: undefined } as unknown as Goal; // no primary key: put rejects
    await expect(repo.saveMapWithGoals({ ...map, mode: "freeform" }, [bad])).rejects.toThrow();
    expect(await repo.getMap("m1")).toEqual(map);
    expect(await repo.getGoal("a")).toMatchObject({ slot: 0 });
  });
});

describe("schema upgrade v1 to v2", () => {
  it("keeps existing goals and defaults pinned/collapsed to false", async () => {
    const { default: Dexie } = await import("dexie");
    const name = "upgrade-test-db";
    const old = new Dexie(name);
    old.version(1).stores({
      maps: "id, updatedAt",
      goals: "id, mapId, parentId, [mapId+parentId]",
      routines: "id, goalId",
      checks: "[routineId+date], routineId, date",
    });
    await old.table("maps").put({ id: "m", title: "T", mode: "mandala", rootGoalId: "g", createdAt: 1, updatedAt: 1 });
    await old.table("goals").put({ id: "g", mapId: "m", parentId: null, text: "Root", slot: 0, x: 0, y: 0, done: true, notes: "n", createdAt: 1, updatedAt: 1 });
    old.close();
    const repo = new DexieRepository(new HaradaDB(name));
    const [g] = await repo.listGoals("m");
    expect(g).toMatchObject({ text: "Root", done: true, notes: "n", pinned: false, collapsed: false });
    expect((await repo.getMap("m"))?.mode).toBe("mandala");
  });

  it("v3 drops the legacy routines and checks tables without migrating", async () => {
    const { default: Dexie } = await import("dexie");
    const name = "upgrade-v3-db";
    const old = new Dexie(name);
    old.version(1).stores({
      maps: "id, updatedAt",
      goals: "id, mapId, parentId, [mapId+parentId]",
      routines: "id, goalId",
      checks: "[routineId+date], routineId, date",
    });
    await old.table("routines").put({ id: "r", goalId: "g", text: "run", weekdays: [1], createdAt: 1, updatedAt: 1 });
    await old.table("checks").put({ routineId: "r", date: "2026-01-01" });
    old.close();
    const db = new HaradaDB(name);
    await db.open();
    expect(db.tables.map((t) => t.name).sort()).toEqual(["dailyChecks", "goals", "maps", "removedItems", "schedule"]);
    expect(await new DexieRepository(db).listDailyChecks()).toEqual([]);
  });
});
