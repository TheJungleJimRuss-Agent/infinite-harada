import { describe, expect, it } from "vitest";
import { DexieRepository, HaradaDB } from "./dexieRepository";
import { createMap } from "./maps";

describe("createMap", () => {
  it("defaults to mandala", async () => {
    const repo = new DexieRepository(new HaradaDB("maps-test-1"));
    expect((await createMap(repo, "a")).mode).toBe("mandala");
  });
  it("accepts a mode", async () => {
    const repo = new DexieRepository(new HaradaDB("maps-test-2"));
    const m = await createMap(repo, "a", "freeform");
    expect((await repo.getMap(m.id))?.mode).toBe("freeform");
    const root = await repo.getGoal(m.rootGoalId);
    expect(root?.parentId).toBeNull();
  });
});
