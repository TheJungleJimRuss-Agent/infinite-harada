import { useState } from "react";
import { WEEKDAY_SHORT } from "../domain/dates";
import { monthGrid, monthOf, monthTitle, shiftMonth } from "../domain/monthGrid";

/** Multi-select mini month picker: tap days to add or remove them. `start` picks the first month shown. */
export function DatePicker({ value, onChange, start }: { value: readonly string[]; onChange: (next: string[]) => void; start: string }) {
  const [month, setMonth] = useState(monthOf(start));
  const toggle = (d: string) => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort());
  return (
    <div className="date-picker" role="group" aria-label="Dates">
      <div className="date-picker-nav">
        <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
        <span aria-live="polite">{monthTitle(month)}</span>
        <button type="button" className="icon-btn" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
      </div>
      <div className="date-picker-grid">
        {WEEKDAY_SHORT.map((w) => <span key={w} className="date-picker-head" aria-hidden="true">{w[0]}</span>)}
        {monthGrid(month).flat().map((d, i) => d === null ? <span key={i} /> : (
          <button
            key={d} type="button" className="date-picker-day" aria-label={d} aria-pressed={value.includes(d)}
            onClick={() => toggle(d)}
          >{Number(d.slice(8))}</button>
        ))}
      </div>
      {value.length > 0 && (
        <ul className="date-chips">
          {value.map((d) => (
            <li key={d}>{d} <button type="button" className="icon-btn" aria-label={`Remove ${d}`} onClick={() => toggle(d)}>×</button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
