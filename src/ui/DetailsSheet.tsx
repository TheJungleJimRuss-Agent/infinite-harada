import { useState } from "react";
import { SWATCHES } from "../domain/colors";
import { isValidDueDate } from "../domain/due";
import type { Goal } from "../domain/types";
import type { Repository } from "../data/repository";
import { Dialog } from "./Dialog";
import { RoutinesEditor } from "./RoutinesEditor";

/** Notes, due date and fill color for one goal. Bottom sheet on phones, centered dialog on desktop. */
export function DetailsSheet({ goal, onSave, onClose, repo, onRoutinesChanged }: {
  goal: Goal; onSave: (next: Goal) => void; onClose: () => void;
  /** When given, the sheet also edits this goal's routines (saved immediately). */
  repo?: Repository; onRoutinesChanged?: () => void;
}) {
  const [notes, setNotes] = useState(goal.notes ?? "");
  const [due, setDue] = useState(isValidDueDate(goal.dueDate) ? goal.dueDate : "");
  const [color, setColor] = useState(goal.color ?? "");

  const save = () => {
    const next: Goal = { ...goal, notes, updatedAt: Date.now() };
    if (isValidDueDate(due)) next.dueDate = due; else delete next.dueDate;
    if (color) next.color = color; else delete next.color;
    onSave(next);
    onClose();
  };

  return (
    <Dialog title={goal.text || "Goal details"} onClose={onClose} className="sheet">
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
        {repo && <RoutinesEditor repo={repo} goalId={goal.id} onChanged={onRoutinesChanged} />}
      </div>
      <div className="row">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" onClick={save}>Save</button>
      </div>
    </Dialog>
  );
}
