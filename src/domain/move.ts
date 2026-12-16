import type { Goal } from "./types";
import { MAX_CHILDREN } from "./tree";

/**
 * Moves a goal to `targetSlot` of the same parent: swaps with the occupant or
 * takes an empty slot. Descendants keep their parentId, so the subtree travels
 * with the goal. Returns only the changed goals; [] when the move is invalid
 * (unknown goal, root, different parent, bad slot) or a no-op.
 */
export function moveGoal(
  goals: readonly Goal[], goalId: string, targetParentId: string, targetSlot: number, now: number,
): Goal[] {
  const g = goals.find((x) => x.id === goalId);
  if (!g || g.parentId === null || g.parentId !== targetParentId) return [];
  if (!Number.isInteger(targetSlot) || targetSlot < 0 || targetSlot >= MAX_CHILDREN) return [];
  if (targetSlot === g.slot) return [];
  const other = goals.find((x) => x.parentId === g.parentId && x.slot === targetSlot && x.id !== g.id);
  const out: Goal[] = [{ ...g, slot: targetSlot, updatedAt: now }];
  if (other) out.push({ ...other, slot: g.slot, updatedAt: now });
  return out;
}

/** Slots (0-7) the goal may be dropped on: every other ring slot of its parent. */
export function validDropSlots(goals: readonly Goal[], goalId: string): number[] {
  const g = goals.find((x) => x.id === goalId);
  if (!g || g.parentId === null) return [];
  return Array.from({ length: MAX_CHILDREN }, (_, i) => i).filter((i) => i !== g.slot);
}
