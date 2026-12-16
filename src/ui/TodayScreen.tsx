import { useCallback, useEffect, useMemo, useState } from "react";
import type { Repository } from "../data/repository";
import { formatSchedule, isChecked, isScheduledOn, routineStreak, toggleCheck } from "../domain/routines";
import type { Goal, Map, Routine, RoutineCheck } from "../domain/types";
import { navigate, routeHref } from "./useRoute";
import { useToday } from "./useToday";

interface Data { maps: Map[]; goals: Goal[]; routines: Routine[]; checks: RoutineCheck[] }

export function TodayScreen({ repo }: { repo: Repository }) {
  const today = useToday();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const maps = await repo.listMaps();
      const [lists, routines, checks] = await Promise.all([
        Promise.all(maps.map((m) => repo.listGoals(m.id))), repo.listRoutines(), repo.listChecks(),
      ]);
      if (live) setData({ maps, goals: lists.flat(), routines, checks });
    })().catch((e) => { if (live) setError(String(e?.message ?? e)); });
    return () => { live = false; };
  }, [repo]);

  const groups = useMemo(() => {
    if (!data) return [];
    const goalById = new globalThis.Map(data.goals.map((g) => [g.id, g]));
    const mapById = new globalThis.Map(data.maps.map((m) => [m.id, m]));
    const byGoal = new globalThis.Map<string, { goal: Goal; map: Map; routines: Routine[] }>();
    for (const r of data.routines) {
      if (!isScheduledOn(r, today)) continue;
      const goal = goalById.get(r.goalId);
      const map = goal && mapById.get(goal.mapId);
      if (!goal || !map) continue;
      const e = byGoal.get(goal.id) ?? { goal, map, routines: [] };
      e.routines.push(r);
      byGoal.set(goal.id, e);
    }
    const out = [...byGoal.values()];
    for (const g of out) g.routines.sort((a, b) => a.createdAt - b.createdAt);
    return out.sort((a, b) => a.map.title.localeCompare(b.map.title) || a.goal.text.localeCompare(b.goal.text));
  }, [data, today]);

  const toggle = useCallback(async (routine: Routine) => {
    if (!data) return;
    const { checks, action } = toggleCheck(data.checks, routine.id, today);
    setData({ ...data, checks });
    try {
      if (action === "add") await repo.addCheck({ routineId: routine.id, date: today });
      else await repo.removeCheck(routine.id, today);
    } catch (e) {
      setData((d) => (d ? { ...d, checks: data.checks } : d));
      setError(String((e as Error)?.message ?? e));
    }
  }, [data, repo, today]);

  const total = groups.reduce((n, g) => n + g.routines.length, 0);
  const doneCount = data ? groups.reduce((n, g) => n + g.routines.filter((r) => isChecked(data.checks, r.id, today)).length, 0) : 0;
  const label = new Date(today + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return (
    <main className="screen">
      <header className="bar">
        <a className="icon-btn" href={routeHref.home} aria-label="Back">←</a>
        <h1>Today</h1>
      </header>
      {error && <p role="alert" className="banner">Storage error: {error}</p>}
      <p className="today-date">{label}{data && total > 0 && ` · ${doneCount}/${total} done`}</p>
      {data && total === 0 && (
        <section className="empty">
          <p className="empty-title">Nothing scheduled today</p>
          <p>Add a routine from a goal's details (the ⋯ button on a cell) and it shows up here on its days.</p>
          <button type="button" className="btn" onClick={() => navigate(routeHref.home)}>Open a map</button>
        </section>
      )}
      {data && groups.map(({ goal, map, routines }) => {
        const name = goal.text || (goal.id === map.rootGoalId ? map.title : "Untitled goal");
        return (
        <section key={goal.id} className="today-group" aria-label={`${name} in ${map.title}`}>
          <h2>
            <a href={routeHref.map(map.id)}>{name}</a>
            <span className="today-map">{map.title}</span>
          </h2>
          <ul className="today-list">
            {routines.map((r) => {
              const checked = isChecked(data.checks, r.id, today);
              const streak = routineStreak(r, data.checks, today);
              return (
                <li key={r.id}>
                  <label className={`routine-row${checked ? " checked" : ""}`}>
                    <input type="checkbox" checked={checked} onChange={() => void toggle(r)} />
                    <span className="routine-text">{r.text}</span>
                    <span className="routine-meta">
                      {streak > 0 ? `${streak}-day streak` : "No streak yet"} · {formatSchedule(r)}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
        );
      })}
    </main>
  );
}
