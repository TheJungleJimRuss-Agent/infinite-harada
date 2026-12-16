import { useCallback, useEffect, useMemo, useState } from "react";
import type { Repository } from "../data/repository";
import { dayMarker, entriesOn } from "../domain/calendarView";
import { canEditCheck } from "../domain/daily";
import { monthGrid, monthOf, monthTitle, shiftMonth } from "../domain/monthGrid";
import { toggleDone as toggleGoalDone } from "../domain/progress";
import type { Goal, Map } from "../domain/types";
import { AddGoalDialog } from "./AddGoalDialog";
import { Checklist } from "./TodayScreen";
import { routeHref } from "./useRoute";
import { useDaily } from "./useDaily";
import { useToday } from "./useToday";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const longDate = (d: string) => new Date(d + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
const STATE_WORD = { overdue: "overdue or missed", open: "to do", done: "all done" } as const;

/** Month grid across all Maps with Goals due or Date-scheduled, and a panel for the chosen day. */
export function CalendarScreen({ repo }: { repo: Repository }) {
  const today = useToday();
  const [maps, setMaps] = useState<Map[] | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState(() => monthOf(today));
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const fail = useCallback((e: unknown) => setError(String((e as Error)?.message ?? e)), []);
  const daily = useDaily(repo, goals, fail);

  useEffect(() => {
    let live = true;
    (async () => {
      const ms = await repo.listMaps();
      const lists = await Promise.all(ms.map((m) => repo.listGoals(m.id)));
      if (live) { setMaps(ms); setGoals(lists.flat()); }
    })().catch((e) => { if (live) fail(e); });
    return () => { live = false; };
  }, [repo, fail]);

  const snap = daily.snapshot;
  const weeks = useMemo(() => monthGrid(month), [month]);
  const markers = useMemo(() => new globalThis.Map(weeks.flat().flatMap((d) => (d && snap ? [[d, dayMarker(snap, d, today)] as const] : []))), [weeks, snap, today]);
  const day = picked ?? today;
  const entries = useMemo(() => (snap ? entriesOn(snap, day, today) : []), [snap, day, today]);
  const mapTitle = (id: string) => maps?.find((m) => m.id === id)?.title ?? "";

  const toggleDone = (g: Goal) => {
    const changed = toggleGoalDone(goals.filter((x) => x.mapId === g.mapId), g.id, Date.now());
    const by = new globalThis.Map(changed.map((x) => [x.id, x]));
    const before = new globalThis.Map(goals.filter((x) => by.has(x.id)).map((x) => [x.id, x]));
    setGoals((all) => all.map((x) => by.get(x.id) ?? x));
    repo.saveGoals(changed).catch((e) => { setGoals((all) => all.map((x) => before.get(x.id) ?? x)); fail(e); });
  };
  const addGoal = async (goal: Goal, changed: Goal[]) => {
    const by = new globalThis.Map([goal, ...changed].map((g) => [g.id, g]));
    try {
      await repo.saveGoals([...by.values()]);
      setGoals((all) => [...all.map((x) => by.get(x.id) ?? x), ...(all.some((x) => x.id === goal.id) ? [] : [goal])]);
      await daily.saveSchedule({ goalId: goal.id, from: day, weekdays: [], dates: [day] });
      setAdding(false);
    } catch (e) { fail(e); }
  };
  const goTo = (m: string) => { setMonth(m); setPicked(null); };

  return (
    <main className="screen">
      <header className="bar">
        <a className="icon-btn" href={routeHref.home} aria-label="Back">←</a>
        <h1>Calendar</h1>
        <button type="button" className="btn" onClick={() => goTo(monthOf(today))}>Today</button>
      </header>
      {error && <p role="alert" className="banner">Storage error: {error}</p>}
      <div className="cal-nav">
        <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => goTo(shiftMonth(month, -1))}>‹</button>
        <h2 aria-live="polite">{monthTitle(month)}</h2>
        <button type="button" className="icon-btn" aria-label="Next month" onClick={() => goTo(shiftMonth(month, 1))}>›</button>
      </div>
      <div className="cal-grid" role="grid" aria-label={monthTitle(month)}>
        {WEEKDAYS.map((w) => <span key={w} className="cal-head" role="columnheader">{w}</span>)}
        {weeks.flat().map((d, i) => {
          if (!d) return <span key={`pad${i}`} className="cal-pad" />;
          const m = markers.get(d) ?? null;
          const label = `${longDate(d)}${m ? `, ${m.count} ${m.count === 1 ? "goal" : "goals"}, ${STATE_WORD[m.state]}` : ", nothing due"}`;
          return (
            <button
              key={d} type="button" role="gridcell" aria-label={label} aria-pressed={d === day}
              className={`cal-day${d === today ? " today" : ""}${d === day ? " picked" : ""}${m ? ` ${m.state}` : ""}`}
              onClick={() => setPicked(d)}
            >
              <span>{Number(d.slice(8))}</span>
              {m && <span className="cal-dot" aria-hidden="true">{m.count}</span>}
            </button>
          );
        })}
      </div>
      <section className="cal-panel" aria-label={`Goals on ${longDate(day)}`}>
        <h2>{longDate(day)}{day === today && " (today)"}</h2>
        {snap && maps && entries.length === 0 && <p className="hint">Nothing due or scheduled on this day.</p>}
        {snap && entries.map((e) => (
          <div key={`${e.kind}-${e.goal.id}`} className={`today-goal cal-entry ${e.kind}`} role="group" aria-label={e.goal.text || "Untitled goal"}>
            <p className="daily-meta"><a href={routeHref.map(e.goal.mapId)}>{mapTitle(e.goal.mapId)}</a>{e.kind === "due" ? " · due date" : " · scheduled"}</p>
            {e.kind === "due" ? (
              <label className={`daily-row${e.done ? " checked" : ""}`}>
                <input type="checkbox" checked={e.done} onChange={() => toggleDone(e.goal)} />
                <span className="daily-text">{e.goal.text || "Untitled goal"}{e.overdue && <strong className="cal-flag"> · Overdue</strong>}</span>
              </label>
            ) : (
              <>
                <h3>{e.goal.text || "Untitled goal"}
                  <span className="today-count">{e.status === "missed" && <strong className="cal-flag">Missed · </strong>}{e.progress.checked}/{e.progress.total}</span>
                </h3>
                <Checklist snap={snap} goalId={e.goal.id} today={day} locked={day > today} onToggle={(id) => { if (canEditCheck(snap, e.goal.id, id, day, today)) daily.toggleCheck(id, day); }} />
              </>
            )}
          </div>
        ))}
        {maps && maps.length > 0 && <button type="button" className="btn" onClick={() => setAdding(true)}>Add goal</button>}
        {adding && maps && <AddGoalDialog maps={maps} goals={goals} onAdd={addGoal} onClose={() => setAdding(false)} />}
        {day > today && entries.some((e) => e.kind === "scheduled") && <p className="hint">Future days cannot be checked yet.</p>}
      </section>
    </main>
  );
}
