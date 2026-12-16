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
  createdAt: number;
  updatedAt: number;
}

export interface Routine {
  id: string;
  goalId: string;
  text: string;
  /** subset of 0-6; all seven = daily */
  weekdays: number[];
  createdAt: number;
  updatedAt: number;
}

export interface RoutineCheck {
  routineId: string;
  /** local YYYY-MM-DD */
  date: string;
}
