/** World-space arrangement of the Today canvas: one labelled group per Map, each Daily goal an island in a grid. */
import type { Bounds } from "../domain/layout";

/** Side of one island's square cell, the gap between cells and the height reserved for a group label (world units). */
export const CELL = 1000;
export const GAP = 140;
export const LABEL_H = 150;
export const COLS = 3;

export interface Placed<T> { item: T; x: number; y: number }
export interface GroupLabel { key: string; title: string; x: number; y: number }
export interface TodayLayout<T> { islands: Placed<T>[]; labels: GroupLabel[]; bounds: Bounds }

/** Groups stack top to bottom; inside a group, islands fill rows of up to COLS cells. */
export function layoutToday<T>(groups: readonly { key: string; title: string; items: readonly T[] }[]): TodayLayout<T> {
  const islands: Placed<T>[] = [];
  const labels: GroupLabel[] = [];
  let y = 0, maxX = 0;
  for (const g of groups) {
    labels.push({ key: g.key, title: g.title, x: 0, y });
    y += LABEL_H;
    g.items.forEach((item, i) => {
      const col = i % COLS, row = Math.floor(i / COLS);
      islands.push({ item, x: col * (CELL + GAP), y: y + row * (CELL + GAP) });
      maxX = Math.max(maxX, col * (CELL + GAP) + CELL);
    });
    const rows = Math.ceil(g.items.length / COLS);
    y += rows * CELL + (rows - 1) * GAP + GAP;
  }
  return { islands, labels, bounds: { minX: 0, minY: 0, maxX, maxY: Math.max(0, y - GAP) } };
}
