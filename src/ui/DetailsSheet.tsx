import { useState } from "react";
import { SWATCHES } from "../domain/colors";
import { isDailyNow } from "../domain/daily";
import { isValidDueDate } from "../domain/due";
import { ALL_WEEKDAYS, WEEKDAY_LONG, WEEKDAY_SHORT } from "../domain/dates";
import type { Goal, ScheduleChange } from "../domain/types";
import { Dialog } from "./Dialog";

/** What the sheet needs to offer the Daily toggle: today's date, this goal's Schedule log and a writer. */
export interface DailyControl { today: string; schedule: readonly ScheduleChange[]; onSchedule: (c: ScheduleChange) => void }

/** The weekdays a Daily goal had last (latest non-off entry), or every day. */
function lastWeekdays(log: readonly ScheduleChange[], goalId: string): number[] {
  let best: ScheduleChange | undefined;
  for (const c of log) if (c.goalId === goalId && c.weekdays !== null && (!best || c.from >= best.from)) best = c;
  return best?.weekdays ?? ALL_WEEKDAYS;
}

/** Notes, due date and fill color for one goal. Bottom sheet on phones, centered dialog on desktop. */
export function DetailsSheet({ goal, onSave, onClose, onDelete, deleteCount = 1, onUnpin, onToggleCollapse, daily }: {
  goal: Goal; onSave: (next: Goal) => void; onClose: () => void;
  /** When given, the sheet offers deleting this goal (and `deleteCount - 1` descendants) after a confirmation. */
  onDelete?: () => void; deleteCount?: number;
  /** Free-form only: when given (the goal is pinned), the sheet offers Unpin. */
  onUnpin?: () => void;
  /** Free-form only: when given (the goal has children), the sheet offers Collapse / Expand. */
  onToggleCollapse?: () => void;
  /** When given, the sheet offers the Daily toggle and weekday picker; changes are written on Save. */
  daily?: DailyControl;
}) {
  const [notes, setNotes] = useState(goal.notes ?? "");
  const [due, setDue] = useState(isValidDueDate(goal.dueDate) ? goal.dueDate : "");
  const [color, setColor] = useState(goal.color ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const wasDaily = daily ? isDailyNow(daily.schedule, goal.id) : false;
  const wasDays = daily ? lastWeekdays(daily.schedule, goal.id) : ALL_WEEKDAYS;
  const [isDaily, setIsDaily] = useState(wasDaily);
  const [days, setDays] = useState<number[]>(wasDays);
  const toggleDay = (d: number) => setDays((cur) => (cur.includes(d) ? (cur.length > 1 ? cur.filter((x) => x !== d) : cur) : [...cur, d].sort()));

  const save = () => {
    const next: Goal = { ...goal, notes, updatedAt: Date.now() };
    if (isValidDueDate(due)) next.dueDate = due; else delete next.dueDate;
    if (color) next.color = color; else delete next.color;
    onSave(next);
    if (daily) {
      const sameDays = days.length === wasDays.length && days.every((d) => wasDays.includes(d));
      if (isDaily !== wasDaily || (isDaily && !sameDays)) {
        daily.onSchedule({ goalId: goal.id, from: daily.today, weekdays: isDaily ? [...days] : null });
      }
    }
    onClose();
  };

  return (
    <Dialog title={goal.text || "Goal details"} onClose={onClose} className="sheet" focusFields={false}>
      <div className="stack">
        <label className="field">
          Notes
          <textarea value={notes} maxLength={5000} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <div className="field">
          <label htmlFor="due-date">Due date</label>
          <div className="due-row">
            <input id="due-date" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            <button type="button" className="btn" disabled={!due} onClick={() => setDue("")}>Clear</button>
          </div>
        </div>
        <fieldset className="swatches" role="radiogroup" aria-label="Fill color">
          <legend>Fill color</legend>
          <button
            type="button" role="radio" aria-checked={color === ""} aria-label="No fill"
            className="swatch none" onClick={() => setColor("")}
          />
          {SWATCHES.map((s) => (
            <button
              key={s.id} type="button" role="radio" aria-checked={color === s.id} aria-label={s.label}
              className="swatch" style={{ "--fill": `var(--fill-${s.id})` } as React.CSSProperties}
              onClick={() => setColor(s.id)}
            >
              {color === s.id && (
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              )}
            </button>
          ))}
        </fieldset>
        {daily && (
          <div className="daily-field stack">
            <label className="check-row">
              <input type="checkbox" checked={isDaily} onChange={(e) => setIsDaily(e.target.checked)} />
              Daily goal
            </label>
            {isDaily && (
              <div className="weekday-row" role="group" aria-label="Days">
                {WEEKDAY_SHORT.map((label, d) => (
                  <button
                    key={d} type="button" className="btn weekday" aria-pressed={days.includes(d)} aria-label={WEEKDAY_LONG[d]}
                    onClick={() => toggleDay(d)}
                  >{label}</button>
                ))}
              </div>
            )}
            <p className="hint">{isDaily ? "Its sub-goals become a checklist to tick each day." : "Turn on to tick this goal (or its sub-goals) every day."}</p>
          </div>
        )}
        {onToggleCollapse && (
          <button type="button" className="btn" onClick={() => { onToggleCollapse(); onClose(); }}>{goal.collapsed ? "Expand" : "Collapse"}</button>
        )}
        {onUnpin && (
          <button type="button" className="btn" onClick={() => { onUnpin(); onClose(); }}>Unpin</button>
        )}
        {onDelete && (confirmDelete ? (
          <div className="stack" role="alert">
            <p>{deleteCount > 1 ? `Delete this goal and its ${deleteCount - 1} sub-goal${deleteCount > 2 ? "s" : ""}? This cannot be undone.` : "Delete this goal? This cannot be undone."}</p>
            <div className="row">
              <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>Keep</button>
              <button type="button" className="btn danger" onClick={() => { onDelete(); onClose(); }}>Confirm delete</button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>Delete goal</button>
        ))}
      </div>
      <div className="row">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" onClick={save}>Save</button>
      </div>
    </Dialog>
  );
}
