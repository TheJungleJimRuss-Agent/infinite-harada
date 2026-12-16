import { newId } from "../domain/id";
import { useEffect, useState, type FormEvent } from "react";
import type { Repository } from "../data/repository";
import { ALL_WEEKDAYS, WEEKDAY_LONG, WEEKDAY_SHORT, formatSchedule, isDaily, normalizeWeekdays } from "../domain/routines";
import type { Routine } from "../domain/types";

/** Add, edit and delete the routines of one goal. Changes save immediately. */
export function RoutinesEditor({ repo, goalId, onChanged }: { repo: Repository; goalId: string; onChanged?: () => void }) {
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [form, setForm] = useState<{ id: string | null; text: string; days: number[] } | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = () =>
    repo.listRoutines(goalId).then((l) => setRoutines(l.sort((a, b) => a.createdAt - b.createdAt)));
  useEffect(() => { reload().catch((e) => setError(String(e?.message ?? e))); }, [repo, goalId]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn: () => Promise<void>) => {
    try { setError(null); await fn(); await reload(); onChanged?.(); }
    catch (e) { setError(String((e as Error)?.message ?? e)); }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!form) return;
    const text = form.text.trim();
    const weekdays = normalizeWeekdays(form.days);
    if (!text || weekdays.length === 0) return;
    const now = Date.now();
    const existing = routines.find((r) => r.id === form.id);
    const routine: Routine = existing
      ? { ...existing, text, weekdays, updatedAt: now }
      : { id: newId(), goalId, text, weekdays, createdAt: now, updatedAt: now };
    void run(async () => { await repo.saveRoutine(routine); setForm(null); });
  };

  const toggleDay = (d: number) =>
    setForm((f) => f && ({ ...f, days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d] }));

  return (
    <section className="routines" aria-label="Routines">
      <h3>Routines</h3>
      <p className="hint">Repeat on a schedule. They show in Today and never change progress.</p>
      {error && <p role="alert" className="banner">Could not save: {error}</p>}
      {routines.length > 0 && (
        <ul className="routine-list">
          {routines.map((r) => (
            <li key={r.id} className="routine-item">
              <span className="routine-text">{r.text}<span className="routine-meta">{formatSchedule(r)}</span></span>
              {confirmId === r.id ? (
                <>
                  <button type="button" className="btn danger" onClick={() => { setConfirmId(null); void run(() => repo.deleteRoutine(r.id)); }}>Confirm delete</button>
                  <button type="button" className="btn" onClick={() => setConfirmId(null)}>Keep</button>
                </>
              ) : (
                <>
                  <button type="button" className="btn" aria-label={`Edit routine ${r.text}`} onClick={() => setForm({ id: r.id, text: r.text, days: r.weekdays })}>Edit</button>
                  <button type="button" className="btn danger" aria-label={`Delete routine ${r.text}`} onClick={() => setConfirmId(r.id)}>Delete</button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {form ? (
        <form className="routine-form" onSubmit={submit}>
          <label className="field">
            Routine
            <input value={form.text} maxLength={120} autoComplete="off" autoFocus onChange={(e) => setForm({ ...form, text: e.target.value })} />
          </label>
          <div className="field" role="group" aria-label="Repeat on">
            <span>Repeat on</span>
            <div className="weekday-row">
              <button type="button" className="btn weekday" aria-pressed={isDaily({ weekdays: form.days })} onClick={() => setForm({ ...form, days: isDaily({ weekdays: form.days }) ? [] : ALL_WEEKDAYS })}>Daily</button>
              {WEEKDAY_SHORT.map((d, i) => (
                <button key={d} type="button" className="btn weekday" aria-pressed={form.days.includes(i)} aria-label={WEEKDAY_LONG[i]} onClick={() => toggleDay(i)}>{d}</button>
              ))}
            </div>
          </div>
          <div className="row">
            <button type="button" className="btn" onClick={() => setForm(null)}>Cancel</button>
            <button type="submit" className="btn primary" disabled={!form.text.trim() || form.days.length === 0}>{form.id ? "Save routine" : "Add routine"}</button>
          </div>
        </form>
      ) : (
        <button type="button" className="btn" onClick={() => setForm({ id: null, text: "", days: ALL_WEEKDAYS })}>Add routine</button>
      )}
    </section>
  );
}
