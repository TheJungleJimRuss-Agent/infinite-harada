import { beforeEach, describe, expect, it } from "vitest";
import { DexieRepository, HaradaDB } from "./dexieRepository";
import type { Repository } from "./repository";
import type { Goal, Map, Routine } from "../domain/types";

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

  it("stores routines and checks and cascades on goal delete", async () => {
    const repo = new DexieRepository(new HaradaDB(dbName));
    const routine: Routine = { id: "r1", goalId: "a", text: "run", weekdays: [0, 1, 2, 3, 4, 5, 6], createdAt: 1, updatedAt: 1 };
    await repo.saveGoal(goal("a", null, 0));
    await repo.saveRoutine(routine);
    await repo.addCheck({ routineId: "r1", date: "2026-01-01" });
    await repo.addCheck({ routineId: "r1", date: "2026-01-01" }); // idempotent
    expect(await repo.listChecks("r1")).toHaveLength(1);
    expect(await repo.listRoutines("a")).toEqual([routine]);

    await repo.deleteGoals(["a"]);
    expect(await repo.getGoal("a")).toBeUndefined();
    expect(await repo.listRoutines()).toEqual([]);
    expect(await repo.listChecks()).toEqual([]);
  });

  it("removes a check and deletes a map with its goals", async () => {
    const repo = new DexieRepository(new HaradaDB(dbName));
    await repo.saveMap(map);
    await repo.saveGoals([goal("root", null, 0)]);
    await repo.addCheck({ routineId: "x", date: "2026-01-02" });
    await repo.removeCheck("x", "2026-01-02");
    expect(await repo.listChecks()).toEqual([]);
    await repo.deleteMap("m1");
    expect(await repo.getMap("m1")).toBeUndefined();
    expect(await repo.listGoals("m1")).toEqual([]);
  });
});
