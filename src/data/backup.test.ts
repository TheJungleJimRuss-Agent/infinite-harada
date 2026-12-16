import { beforeEach, describe, expect, it } from "vitest";
import { BACKUP_VERSION, buildBackup, validateBackup } from "./backup";
import { DexieRepository, HaradaDB } from "./dexieRepository";
import type { Goal, Map } from "../domain/types";

const map: Map = { id: "m1", title: "Life", mode: "mandala", rootGoalId: "g1", createdAt: 1, updatedAt: 2 };
const goal: Goal = { id: "g1", mapId: "m1", parentId: null, text: "Root", slot: 0, x: 0, y: 0, done: false, notes: "", createdAt: 1, updatedAt: 1 };
const goal2: Goal = { ...goal, id: "g2", parentId: "g1", slot: 3, dueDate: "2026-12-31", color: "#fde" };
const sched = { goalId: "g1", from: "2026-01-01", weekdays: [1, 3] };
const check = { goalId: "g2", date: "2026-01-02" };
const removed = { goalId: "gx", parentId: "g1", text: "old", createdDate: "2026-01-01", removedDate: "2026-01-04" };

let n = 0;
let dbName: string;
beforeEach(() => { dbName = `backup-test-${n++}`; });
const fresh = () => new DexieRepository(new HaradaDB(dbName));
const valid = () => ({
  version: BACKUP_VERSION, exportedAt: "2026-01-01T00:00:00.000Z",
  maps: [map], goals: [goal, goal2], schedule: [sched], checks: [check], removed: [removed],
});

describe("validateBackup versions and new fields", () => {
  it("BACKUP_VERSION is 4", () => expect(BACKUP_VERSION).toBe(4));
  it("imports an old backup with legacy routines and ignores them", () => {
    const old = { version: 2, exportedAt: "2026-01-01T00:00:00.000Z", maps: [map], goals: [goal, goal2],
      routines: [{ id: "r1", goalId: "g2", text: "run", weekdays: [1, 3], createdAt: 1, updatedAt: 1 }],
      routineChecks: [{ routineId: "r1", date: "2026-01-02" }] };
    const r = validateBackup(old);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.snapshot.schedule).toEqual([]);
      expect(r.snapshot.checks).toEqual([]);
      expect(r.snapshot.removed).toEqual([]);
      expect(r.snapshot).not.toHaveProperty("routines");
    }
  });
  it("imports a malformed legacy routines field in an old backup without complaint", () => {
    expect(validateBackup({ ...valid(), version: 2, schedule: undefined, checks: undefined, removed: undefined, routines: "junk" }).ok).toBe(true);
  });
  it("round-trips a Date schedule through export and import", async () => {
    const src = fresh();
    await src.saveMap(map);
    await src.saveGoals([goal, goal2]);
    const dated = { goalId: "g2", from: "2026-01-01", weekdays: [], dates: ["2026-01-05", "2026-01-09"] };
    await src.saveScheduleChange(dated);
    const parsed = validateBackup(JSON.parse(JSON.stringify(await buildBackup(src))));
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.snapshot.schedule).toEqual([dated]);
  });
  it("accepts weekday and date entries together, rejects malformed dates", () => {
    const dated = { goalId: "g2", from: "2026-01-01", weekdays: [], dates: ["2026-01-05"] };
    expect(validateBackup({ ...valid(), schedule: [sched, dated] }).ok).toBe(true);
    expect(validateBackup({ ...valid(), schedule: [{ ...dated, dates: ["soon"] }] }).ok).toBe(false);
    expect(validateBackup({ ...valid(), schedule: [{ ...dated, dates: "2026-01-05" }] }).ok).toBe(false);
    expect(validateBackup({ ...valid(), schedule: [{ ...dated, weekdays: [1] }] }).ok).toBe(false); // mixed shape
    expect(validateBackup({ ...valid(), schedule: [{ ...dated, weekdays: null }] }).ok).toBe(false);
  });
  it("imports a v3 backup with only weekday entries", () => {
    const r = validateBackup({ ...valid(), version: 3 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.snapshot.schedule).toEqual([sched]);
  });
  it("imports a v1 backup and fills pinned/collapsed defaults", () => {
    const r = validateBackup({ ...valid(), version: 1 });
    expect(r.ok).toBe(true);
    if (r.ok) for (const g of r.snapshot.goals) { expect(g.pinned).toBe(false); expect(g.collapsed).toBe(false); }
  });
  it("round-trips pinned and collapsed", async () => {
    const repo = fresh();
    await repo.saveMap({ ...map, mode: "freeform" });
    await repo.saveGoals([{ ...goal, pinned: true, collapsed: true }]);
    const b = await buildBackup(repo);
    const r = validateBackup(JSON.parse(JSON.stringify(b)));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.snapshot.goals[0]).toMatchObject({ pinned: true, collapsed: true });
  });
  it("rejects non-boolean pinned", () => {
    expect(validateBackup({ ...valid(), goals: [{ ...goal, pinned: "yes" }] }).ok).toBe(false);
  });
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
    ["missing schedule", { ...valid(), schedule: undefined }],
    ["missing checks", { ...valid(), checks: undefined }],
    ["missing removed", { ...valid(), removed: undefined }],
    ["goals not array", { ...valid(), goals: {} }],
    ["map missing title", { ...valid(), maps: [{ ...map, title: undefined }] }],
    ["map bad mode", { ...valid(), maps: [{ ...map, mode: "weird" }] }],
    ["goal bad slot type", { ...valid(), goals: [{ ...goal, slot: "1" }] }],
    ["goal missing id", { ...valid(), goals: [{ ...goal, id: undefined }] }],
    ["goal bad dueDate type", { ...valid(), goals: [{ ...goal, dueDate: 5 }] }],
    ["schedule bad weekdays", { ...valid(), schedule: [{ ...sched, weekdays: [9] }] }],
    ["schedule duplicate", { ...valid(), schedule: [sched, sched] }],
    ["check missing date", { ...valid(), checks: [{ goalId: "g2" }] }],
    ["check duplicate", { ...valid(), checks: [check, check] }],
    ["removed missing text", { ...valid(), removed: [{ ...removed, text: undefined }] }],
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
    await src.saveScheduleChange(sched);
    await src.addDailyCheck(check);
    await src.replaceAll({ ...(await src.exportAll()), removed: [removed] });
    const json = JSON.stringify(await buildBackup(src));

    const dst = new DexieRepository(new HaradaDB(`${dbName}-dst`));
    const parsed = validateBackup(JSON.parse(json));
    if (!parsed.ok) throw new Error(parsed.error);
    await dst.replaceAll(parsed.snapshot);
    expect(await dst.listMaps()).toEqual([map]);
    expect((await dst.listGoals("m1")).sort((a, b) => a.id.localeCompare(b.id))).toEqual([goal, goal2].map((g) => ({ ...g, pinned: false, collapsed: false })));
    expect(await dst.listSchedule()).toEqual([sched]);
    expect(await dst.listDailyChecks()).toEqual([check]);
    expect(await dst.listRemovedItems()).toEqual([removed]);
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
    await repo.saveScheduleChange({ ...sched, goalId: "oldg" });
    await repo.addDailyCheck({ goalId: "oldg", date: "2020-01-01" });
    const parsed = validateBackup(valid());
    if (!parsed.ok) throw new Error(parsed.error);
    await repo.replaceAll(parsed.snapshot);
    expect((await repo.listMaps()).map((m) => m.id)).toEqual(["m1"]);
    expect(await repo.getGoal("oldg")).toBeUndefined();
    expect(await repo.listSchedule()).toEqual([sched]);
    expect(await repo.listDailyChecks()).toEqual([check]);
  });

  it("leaves existing data untouched when a file is rejected, and rolls back a failing replace", async () => {
    const repo = fresh();
    await repo.saveMap(map);
    await repo.saveGoal(goal);
    expect(validateBackup({ ...valid(), version: 99 }).ok).toBe(false);
    expect((await repo.listMaps()).length).toBe(1);

    // A snapshot that passes types but fails mid-transaction (duplicate checks keys are fine; duplicate map ids throw on bulkAdd).
    const bad = { maps: [{ ...map, id: "x" }, { ...map, id: "x" }], goals: [], schedule: [], checks: [], removed: [] };
    await expect(repo.replaceAll(bad)).rejects.toThrow();
    expect((await repo.listMaps()).map((m) => m.id)).toEqual(["m1"]);
    expect(await repo.getGoal("g1")).toEqual(goal);
  });
});
