export type MapMode = "mandala" | "freeform";

export interface Map {
  id: string;
  title: string;
  mode: MapMode;
  rootGoalId: string;
  createdAt: number;
  updatedAt: number;
}

export interface Goal {
  id: string;
  mapId: string;
  parentId: string | null;
  text: string;
  /** 0-7, mandala only */
  slot: number;
  /** free-form only */
  x: number;
  y: number;
  done: boolean;
  notes: string;
  /** date-only, local YYYY-MM-DD */
  dueDate?: string;
  color?: string;
  /** free-form only: hand-placed, Layout skips it. Absent = false */
  pinned?: boolean;
  /** free-form only: descendants hidden. Absent = false */
  collapsed?: boolean;
  createdAt: number;
  updatedAt: number;
}

/** One dated entry in a Daily goal's Schedule log. `weekdays: null` = Daily turned off from `from`. */
export interface ScheduleChange {
  goalId: string;
  /** local YYYY-MM-DD */
  from: string;
  /** subset of 0-6, or null for off. A Date schedule entry keeps this `[]` so it still counts as on. */
  weekdays: number[] | null;
  /** Date schedule: due on exactly these local YYYY-MM-DD dates (and `weekdays` is `[]`). Absent = weekday Schedule. */
  dates?: string[];
}

/** One ticked Checklist item for one date. */
export interface DailyCheck {
  goalId: string;
  /** local YYYY-MM-DD */
  date: string;
}

/** Kept when a Goal that is (or was) a Checklist item is deleted, so history still adds up. */
export interface RemovedItem {
  goalId: string;
  parentId: string;
  text: string;
  /** local YYYY-MM-DD */
  createdDate: string;
  /** local YYYY-MM-DD; the item is required through the day before */
  removedDate: string;
}
