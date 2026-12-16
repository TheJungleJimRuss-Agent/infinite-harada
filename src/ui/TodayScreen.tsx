import { useEffect, useMemo, useState } from "react";
import type { Repository } from "../data/repository";
import { checklist, dayProgress, isItemChecked, scheduleAt, type DailySnapshot } from "../domain/daily";
import type { Goal, Map } from "../domain/types";
import { navigate, routeHref } from "./useRoute";
import { useDaily } from "./useDaily";
import { useToday } from "./useToday";

/** One Checklist: ordinary items are checkboxes; nested Daily goals are read-only and expand to their own Checklist. */
export function Checklist({ snap, goalId, today, onToggle, locked = false }: {
  snap: DailySnapshot; goalId: string; today: string; onToggle: (id: string) => void; locked?: boolean;
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  return (
    <ul className="today-list">
      {checklist(snap, goalId, today).map((item) => {
        const checked = isItemChecked(snap, item, today);
        const name = item.text || "Untitled goal";
        if (item.kind === "nested") {
          const p = dayProgress(snap, item.id, today);
          const expanded = open.has(item.id);
          return (
            <li key={item.id}>
              <div className={`daily-row nested${checked ? " checked" : ""}`}>
                <input type="checkbox" checked={checked} disabled readOnly aria-label={`${name} (done when its checklist is done)`} />
                <button
                  type="button" className="nested-toggle" aria-expanded={expanded}
                  onClick={() => setOpen((o) => { const n = new Set(o); if (!n.delete(item.id)) n.add(item.id); return n; })}
                >
                  <span className="daily-text">{name}</span>
                  <span className="daily-meta">{p.checked}/{p.total} <span aria-hidden="true">{expanded ? "▾" : "▸"}</span></span>
                </button>
              </div>
              {expanded && <div className="nested-list"><Checklist snap={snap} goalId={item.id} today={today} onToggle={onToggle} locked={locked} /></div>}
            </li>
          );
        }
        return (
          <li key={item.id}>
            <label className={`daily-row${checked ? " checked" : ""}`}>
              <input type="checkbox" checked={checked} disabled={locked} onChange={() => onToggle(item.id)} />
              <span className="daily-text">{name}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

/** Top-level Daily goals due today (with a requirement), grouped by Map, each with its Checklist. */
export function TodayScreen({ repo }: { repo: Repository }) {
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
    })().catch((e) => { if (live) setError(String(e?.message ?? e)); });
    return () => { live = false; };
  }, [repo]);

  const snap = daily.snapshot;
  const groups = useMemo(() => {
    if (!snap || !maps) return [];
    const byId = new globalThis.Map(goals.map((g) => [g.id, g]));
    const out = maps.map((map) => ({ map, goals: [] as Goal[] }));
    const byMap = new globalThis.Map(out.map((o) => [o.map.id, o]));
    for (const id of new Set(snap.schedule.map((c) => c.goalId))) {
      const g = byId.get(id);
      if (!g || checklist(snap, id, today).length === 0) continue;
      if (g.parentId && scheduleAt(snap.schedule, g.parentId, today)?.weekdays != null) continue; // part of an outer Daily goal
      byMap.get(g.mapId)?.goals.push(g);
    }
    for (const o of out) o.goals.sort((a, b) => a.text.localeCompare(b.text));
    return out.filter((o) => o.goals.length > 0).sort((a, b) => a.map.title.localeCompare(b.map.title));
  }, [snap, maps, goals, today]);

  const totals = snap ? groups.flatMap((g) => g.goals).reduce((t, g) => {
    const p = dayProgress(snap, g.id, today);
    return { checked: t.checked + p.checked, total: t.total + p.total };
  }, { checked: 0, total: 0 }) : { checked: 0, total: 0 };
  const label = new Date(today + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const ready = !!snap && !!maps;

  return (
    <main className="screen">
      <header className="bar">
        <a className="icon-btn" href={routeHref.home} aria-label="Back">←</a>
        <h1>Today</h1>
      </header>
      {error && <p role="alert" className="banner">Storage error: {error}</p>}
      <p className="today-date">{label}{ready && totals.total > 0 && ` · ${totals.checked}/${totals.total} done`}</p>
      {ready && groups.length === 0 && (
        <section className="empty">
          <p className="empty-title">Nothing due today</p>
          <p>Turn on Daily in a goal's details (the ⋯ button on a cell) and it shows up here on its days.</p>
          <button type="button" className="btn" onClick={() => navigate(routeHref.home)}>Open a map</button>
        </section>
      )}
      {ready && groups.map(({ map, goals: list }) => (
        <section key={map.id} className="today-group" aria-label={map.title}>
          <h2><a href={routeHref.map(map.id)}>{map.title}</a></h2>
          {list.map((g) => {
            const p = dayProgress(snap, g.id, today);
            const name = g.text || (g.id === map.rootGoalId ? map.title : "Untitled goal");
            return (
              <div key={g.id} className="today-goal" role="group" aria-label={name}>
                <h3>{name}<span className="today-count">{p.checked}/{p.total}</span></h3>
                <Checklist snap={snap} goalId={g.id} today={today} onToggle={(id) => daily.toggleCheck(id, today)} />
              </div>
            );
          })}
        </section>
      ))}
    </main>
  );
}
