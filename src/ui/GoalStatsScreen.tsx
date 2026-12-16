import { useEffect, useMemo, useState } from "react";
import type { Repository } from "../data/repository";
import { breakdown, checklist, completionRate, isItemChecked, isDailyNow, streakOrNull, type DailySnapshot } from "../domain/daily";
import { calendarState, lockReason, monthGrid, monthOf, shiftMonth, type CalendarState } from "../domain/monthGrid";
import { percent } from "../domain/statsView";
import type { Goal, Map } from "../domain/types";
import { routeHref } from "./useRoute";
import { useDaily } from "./useDaily";
import { useToday } from "./useToday";

const longDate = (d: string) => new Date(d + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const STATE_LABEL: Record<CalendarState, string> = {
  complete: "complete", missed: "missed", pending: "pending", notdue: "not due", future: "upcoming", none: "no requirement",
};

/** One Daily goal's Statistics: Streaks, rates, a month calendar with past-day edits, and a per-item breakdown. */
export function GoalStatsScreen({ repo, goalId }: { repo: Repository; goalId: string }) {
  const today = useToday();
  const [maps, setMaps] = useState<Map[] | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState(() => monthOf(today));
  const [selected, setSelected] = useState<string | null>(null);
  const daily = useDaily(repo, goals, (e) => setError(String((e as Error)?.message ?? e)));

  useEffect(() => {
    let live = true;
    (async () => {
      const ms = await repo.listMaps();
      const lists = await Promise.all(ms.map((m) => repo.listGoals(m.id)));
      if (live) { setMaps(ms); setGoals(lists.flat()); }
    })().catch((e) => { if (live) setError(String((e as Error)?.message ?? e)); });
    return () => { live = false; };
  }, [repo]);

  const snap = daily.snapshot;
  const goal = goals.find((g) => g.id === goalId);
  const ready = !!snap && !!maps;
  const known = ready && !!goal && snap.schedule.some((c) => c.goalId === goalId);
  const map = maps?.find((m) => m.id === goal?.mapId);
  const name = goal ? goal.text || (map && goal.id === map.rootGoalId ? map.title : "Untitled goal") : "";
  const stats = useMemo(() => {
    if (!snap || !known) return null;
    return {
      streak: streakOrNull(snap, goalId, today),
      rates: ([7, 30, "all"] as const).map((w) => completionRate(snap, goalId, w, today)),
      rows: breakdown(snap, goalId, today),
    };
  }, [snap, known, goalId, today]);

  return (
    <main className="screen">
      <header className="bar">
        <a className="icon-btn" href={routeHref.stats} aria-label="Back to Statistics">←</a>
        <h1>{name || "Statistics"}</h1>
      </header>
      {error && <p role="alert" className="banner">Storage error: {error}</p>}
      {ready && !known && (
        <section className="empty">
          <p className="empty-title">This goal has no Daily history</p>
          <a className="btn" href={routeHref.stats}>Back to Statistics</a>
        </section>
      )}
      {snap && stats && (
        <>
          <p className="today-date">{map?.title}{!isDailyNow(snap.schedule, goalId) && " · Daily is off"}</p>
          <section className="stats-tiles" aria-label="Goal overview">
            {stats.streak && <Tile label="Current streak" value={`${stats.streak.current}`} unit="days" />}
            {stats.streak && <Tile label="Best streak" value={`${stats.streak.best}`} unit="days" />}
            <Tile label="Last 7 days" value={percent(stats.rates[0])} />
            <Tile label="Last 30 days" value={percent(stats.rates[1])} />
            <Tile label="All time" value={percent(stats.rates[2])} />
          </section>
          <section aria-label="Calendar">
            <div className="cal-nav">
              <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
              <h2>{new Date(`${month}-01T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2>
              <button type="button" className="icon-btn" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
            </div>
            <div className="cal-grid">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="cal-head" aria-hidden="true">{d}</span>)}
              {monthGrid(month).flat().map((date, i) => {
                if (!date) return <span key={`b${i}`} className="cal-day blank" aria-hidden="true" />;
                const st = calendarState(snap, goalId, date, today);
                return (
                  <button
                    key={date} type="button" className={`cal-day ${st}${date === selected ? " selected" : ""}`}
                    aria-label={`${longDate(date)}: ${STATE_LABEL[st]}`} aria-pressed={date === selected}
                    onClick={() => setSelected(date === selected ? null : date)}
                  >{Number(date.slice(8))}</button>
                );
              })}
            </div>
          </section>
          {selected && <DayPanel snap={snap} goalId={goalId} date={selected} today={today} onToggle={(id) => daily.toggleCheck(id, selected)} />}
          <section aria-label="Items">
            <h2 className="stats-h">Items</h2>
            {stats.rows.length === 0 ? <p className="day-note">No items counted yet.</p> : (
              <ul className="break-list">
                {stats.rows.map((r) => (
                  <li key={r.id} className="break-row">
                    <span>{r.text || "Untitled goal"}{r.removed && <span className="break-tag">removed</span>}</span>
                    <span className="daily-meta">{r.required} required · {r.checked} checked · {r.missed} missed</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}

/** The Checklist as it was on one date, with toggles when the day is editable. */
function DayPanel({ snap, goalId, date, today, onToggle }: {
  snap: DailySnapshot; goalId: string; date: string; today: string; onToggle: (itemId: string) => void;
}) {
  const reason = lockReason(snap, goalId, date, today);
  const items = checklist(snap, goalId, date);
  return (
    <section className="day-panel" aria-label={`Checklist for ${longDate(date)}`}>
      <h2>{longDate(date)}</h2>
      {reason && <p className="day-note" role="status">{reason}</p>}
      {items.length > 0 && date <= today && (
        <ul className="today-list">
          {items.map((item) => {
            const checked = isItemChecked(snap, item, date);
            const name = item.text || "Untitled goal";
            const label = item.removed ? `${name} (removed)` : name;
            return (
              <li key={item.id}>
                {item.kind === "nested" ? (
                  <div className={`daily-row nested${checked ? " checked" : ""}`}>
                    <input type="checkbox" checked={checked} disabled readOnly aria-label={`${name} (done when its checklist is done)`} />
                    <span className="daily-text"><a href={routeHref.statsGoal(item.id)}>{name}</a></span>
                  </div>
                ) : (
                  <label className={`daily-row${checked ? " checked" : ""}`}>
                    <input type="checkbox" checked={checked} onChange={() => onToggle(item.id)} />
                    <span className="daily-text">{label}</span>
                  </label>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Tile({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="stats-tile" role="group" aria-label={label}>
      <span className="daily-meta">{label}</span>
      <span className="stats-value">{value}{unit && <small> {unit}</small>}</span>
    </div>
  );
}
