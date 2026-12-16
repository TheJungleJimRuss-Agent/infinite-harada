import { useMemo, useState } from "react";
import { newChild } from "../domain/freeform";
import { newId } from "../domain/id";
import { recomputeFrom } from "../domain/progress";
import type { Goal, Map } from "../domain/types";
import { Dialog } from "./Dialog";

/** Pick a Map and parent (default the Map's Root goal) and name a new Goal; `onAdd` receives it with any ancestors it un-completes. */
export function AddGoalDialog({ maps, goals, onAdd, onClose }: {
  maps: readonly Map[]; goals: readonly Goal[]; onAdd: (goal: Goal, changed: Goal[]) => void | Promise<void>; onClose: () => void;
}) {
  const [mapId, setMapId] = useState(maps[0]?.id ?? "");
  const map = maps.find((m) => m.id === mapId);
  const [parentPick, setParentPick] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inMap = useMemo(() => goals.filter((g) => g.mapId === mapId), [goals, mapId]);
  const parentId = parentPick && inMap.some((g) => g.id === parentPick) ? parentPick : map?.rootGoalId ?? "";

  const submit = () => {
    const name = text.trim();
    if (!map || !name) return;
    const now = Date.now();
    const goal = newChild(map, inMap, parentId, name, newId(), now);
    if (!goal) { setError("This Goal already has 8 children. Pick another parent."); return; }
    onAdd(goal, recomputeFrom([...inMap, goal], parentId, now));
  };

  return (
    <Dialog title="Add goal" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="field">Map
          <select value={mapId} onChange={(e) => { setMapId(e.target.value); setParentPick(null); setError(null); }}>
            {maps.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
          </select>
        </label>
        <label className="field">Parent
          <select value={parentId} onChange={(e) => { setParentPick(e.target.value); setError(null); }}>
            {inMap.map((g) => <option key={g.id} value={g.id}>{g.text || "Untitled goal"}{g.id === map?.rootGoalId ? " (Root)" : ""}</option>)}
          </select>
        </label>
        <label className="field">Goal
          <input value={text} onChange={(e) => { setText(e.target.value); setError(null); }} />
        </label>
        {error && <p role="alert" className="banner">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={!text.trim()}>Add</button>
        </div>
      </form>
    </Dialog>
  );
}
