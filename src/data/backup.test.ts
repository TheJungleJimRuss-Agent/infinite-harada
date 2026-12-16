import { beforeEach, describe, expect, it } from "vitest";
import { BACKUP_VERSION, buildBackup, validateBackup } from "./backup";
import { DexieRepository, HaradaDB } from "./dexieRepository";
import type { Goal, Map, Routine } from "../domain/types";

const map: Map = { id: "m1", title: "Life", mode: "mandala", rootGoalId: "g1", createdAt: 1, updatedAt: 2 };
const goal: Goal = { id: "g1", mapId: "m1", parentId: null, text: "Root", slot: 0, x: 0, y: 0, done: false, notes: "", createdAt: 1, updatedAt: 1 };
const goal2: Goal = { ...goal, id: "g2", parentId: "g1", slot: 3, dueDate: "2026-12-31", color: "#fde" };
const routine: Routine = { id: "r1", goalId: "g2", text: "run", weekdays: [1, 3], createdAt: 1, updatedAt: 1 };

let n = 0;
let dbName: string;
beforeEach(() => { dbName = `backup-test-${n++}`; });
const fresh = () => new DexieRepository(new HaradaDB(dbName));
const valid = () => ({
  version: BACKUP_VERSION, exportedAt: "2026-01-01T00:00:00.000Z",
  maps: [map], goals: [goal, goal2], routines: [routine], routineChecks: [{ routineId: "r1", date: "2026-01-02" }],
});

describe("validateBackup", () => {
  it("accepts a valid file", () => {
    const r = validateBackup(valid());
    expect(r.ok).toBe(true);
  });
  it.each([
    ["not an object", "hello"],
    ["null", null],
    ["wrong version", { ...valid(), version: 99 }],
    ["missing version", { ...valid(), version: undefined }],
    ["missing exportedAt", { ...valid(), exportedAt: undefined }],
    ["missing goals", { ...valid(), goals: undefined }],
    ["missing routineChecks", { ...valid(), routineChecks: undefined }],
    ["goals not array", { ...valid(), goals: {} }],
    ["map missing title", { ...valid(), maps: [{ ...map, title: undefined }] }],
    ["map bad mode", { ...valid(), maps: [{ ...map, mode: "weird" }] }],
    ["goal bad slot type", { ...valid(), goals: [{ ...goal, slot: "1" }] }],
    ["goal missing id", { ...valid(), goals: [{ ...goal, id: undefined }] }],
    ["goal bad dueDate type", { ...valid(), goals: [{ ...goal, dueDate: 5 }] }],
    ["routine bad weekdays", { ...valid(), routines: [{ ...routine, weekdays: [9] }] }],
    ["check missing date", { ...valid(), routineChecks: [{ routineId: "r1" }] }],
    ["duplicate goal ids", { ...valid(), goals: [goal, goal] }],
  ])("rejects %s", (_name, input) => {
    const r = validateBackup(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.length).toBeGreaterThan(0);
  });
});

describe("export / import", () => {
  it("round-trips into an empty database", async () => {
    const src = fresh();
    await src.saveMap(map);
    await src.saveGoals([goal, goal2]);
    await src.saveRoutine(routine);
    await src.addCheck({ routineId: "r1", date: "2026-01-02" });
    const json = JSON.stringify(await buildBackup(src));

    const dst = new DexieRepository(new HaradaDB(`${dbName}-dst`));
    const parsed = validateBackup(JSON.parse(json));
    if (!parsed.ok) throw new Error(parsed.error);
    await dst.replaceAll(parsed.snapshot);
    expect(await dst.listMaps()).toEqual([map]);
    expect((await dst.listGoals("m1")).sort((a, b) => a.id.localeCompare(b.id))).toEqual([goal, goal2]);
    expect(await dst.listRoutines()).toEqual([routine]);
    expect(await dst.listChecks()).toEqual([{ routineId: "r1", date: "2026-01-02" }]);
  });

  it("includes version and exportedAt", async () => {
    const b = await buildBackup(fresh());
    expect(b.version).toBe(BACKUP_VERSION);
    expect(Number.isNaN(Date.parse(b.exportedAt))).toBe(false);
  });

  it("replaces existing data entirely", async () => {
    const repo = fresh();
    await repo.saveMap({ ...map, id: "old" });
    await repo.saveGoal({ ...goal, id: "oldg", mapId: "old" });
    await repo.saveRoutine({ ...routine, id: "oldr" });
    await repo.addCheck({ routineId: "oldr", date: "2020-01-01" });
    const parsed = validateBackup(valid());
    if (!parsed.ok) throw new Error(parsed.error);
    await repo.replaceAll(parsed.snapshot);
    expect((await repo.listMaps()).map((m) => m.id)).toEqual(["m1"]);
    expect(await repo.getGoal("oldg")).toBeUndefined();
    expect((await repo.listRoutines()).map((r) => r.id)).toEqual(["r1"]);
    expect(await repo.listChecks()).toEqual([{ routineId: "r1", date: "2026-01-02" }]);
  });

  it("leaves existing data untouched when a file is rejected, and rolls back a failing replace", async () => {
    const repo = fresh();
    await repo.saveMap(map);
    await repo.saveGoal(goal);
    expect(validateBackup({ ...valid(), version: 2 }).ok).toBe(false);
    expect((await repo.listMaps()).length).toBe(1);

    // A snapshot that passes types but fails mid-transaction (duplicate checks keys are fine; duplicate map ids throw on bulkAdd).
    const bad = { maps: [{ ...map, id: "x" }, { ...map, id: "x" }], goals: [], routines: [], routineChecks: [] };
    await expect(repo.replaceAll(bad)).rejects.toThrow();
    expect((await repo.listMaps()).map((m) => m.id)).toEqual(["m1"]);
    expect(await repo.getGoal("g1")).toEqual(goal);
  });
});
