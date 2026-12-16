import { newId } from "../domain/id";
import type { Goal, Map, MapMode } from "../domain/types";
import type { Repository } from "./repository";

export const DEFAULT_MAP_TITLE = "Untitled map";

/** Creates a map plus its root Goal (parentId null) and saves both. */
export async function createMap(repo: Repository, title: string, mode: MapMode = "mandala"): Promise<Map> {
  const now = Date.now();
  const rootGoalId = newId();
  const map: Map = {
    id: newId(),
    title: title.trim() || DEFAULT_MAP_TITLE,
    mode,
    rootGoalId,
    createdAt: now,
    updatedAt: now,
  };
  const root: Goal = {
    id: rootGoalId, mapId: map.id, parentId: null, text: "", slot: 0, x: 0, y: 0,
    done: false, notes: "", createdAt: now, updatedAt: now,
  };
  await repo.saveMap(map);
  await repo.saveGoal(root);
  return map;
}

export async function renameMap(repo: Repository, map: Map, title: string): Promise<Map> {
  const renamed = { ...map, title: title.trim() || map.title, updatedAt: Date.now() };
  await repo.saveMap(renamed);
  return renamed;
}
