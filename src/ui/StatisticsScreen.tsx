import { useEffect, useMemo, useRef, useState } from "react";
import type { Repository } from "../data/repository";
import { completionRate, overallStreaks } from "../domain/daily";
import { goalStatRows, heatmapWeeks, percent } from "../domain/statsView";
import type { Goal, Map } from "../domain/types";
import { navigate, routeHref } from "./useRoute";
import { useDaily } from "./useDaily";
import { useToday } from "./useToday";

const cellLabel = (date: string, value: number | null, future: boolean) => {
  const day = new Date(date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  return future ? `${day}: upcoming` : value === null ? `${day}: nothing due` : `${day}: ${Math.round(value * 100)}% done`;
};

/** Statistics overview: overall Streaks and completion rates, a year heatmap and a per-goal list. */
export function StatisticsScreen({ repo }: { repo: Repository }) {
  const today = useToday();
  const [maps, setMaps] = useState<Map[] | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [error, setError] = useState<string | null>(null);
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
  const heatRef = useRef<HTMLDivElement>(null);
  const data = useMemo(() => {
    if (!snap || !maps) return null;
    return {
      streak: overallStreaks(snap, today),
      rates: ([7, 30, "all"] as const).map((w) => completionRate(snap, null, w, today)),
      weeks: heatmapWeeks(snap, today),
      rows: goalStatRows(snap, maps, today),
    };
  }, [snap, maps, today]);

  const loaded = data !== null && data.rows.length > 0;
  useEffect(() => { // start at the newest weeks
    const el = heatRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [loaded]);

  return (
    <main className="screen">
      <header className="bar">
        <a className="icon-btn" href={routeHref.home} aria-label="Back">←</a>
        <h1>Statistics</h1>
      </header>
      {error && <p role="alert" className="banner">Storage error: {error}</p>}
      {data && data.rows.length === 0 && (
        <section className="empty">
          <p className="empty-title">Mark a goal as Daily to see statistics</p>
          <p>Turn on Daily in a goal's details (the ⋯ button on a cell).</p>
          <button type="button" className="btn" onClick={() => navigate(routeHref.home)}>Open a map</button>
        </section>
      )}
      {data && data.rows.length > 0 && (
        <>
          <section className="stats-tiles" aria-label="Overview">
            <Tile label="Current streak" value={`${data.streak.current}`} unit="days" />
            <Tile label="Best streak" value={`${data.streak.best}`} unit="days" />
            <Tile label="Last 7 days" value={percent(data.rates[0])} />
            <Tile label="Last 30 days" value={percent(data.rates[1])} />
            <Tile label="All time" value={percent(data.rates[2])} />
          </section>
          <section aria-label="Year heatmap">
            <h2 className="stats-h">Last year</h2>
            <div className="heat-scroll" ref={heatRef} tabIndex={0} role="group" aria-label="Heatmap, scrolls sideways">
              <div className="heat-grid">
                {data.weeks.map((col) => col.map((c) => (
                  <span
                    key={c.date} role="img" className={`heat-cell lv-${c.level ?? "n"}`}
                    title={cellLabel(c.date, c.value, c.future)} aria-label={cellLabel(c.date, c.value, c.future)}
                  />
                )))}
              </div>
            </div>
          </section>
          <section aria-label="Daily goals">
            <h2 className="stats-h">Daily goals</h2>
            <ul className="stats-list">
              {data.rows.map((r) => (
                <li key={r.id}>
                  <a className="stats-row" href={routeHref.statsGoal(r.id)}>
                    <div className="stats-name"><span>{r.name}</span><span className="daily-meta">{r.mapTitle}</span></div>
                    <div className="stats-nums">
                      {r.streak && <span><b>{r.streak.current}</b> day streak</span>}
                      <span><b>{percent(r.rate)}</b> all time</span>
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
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
