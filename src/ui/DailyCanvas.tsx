import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { computeLayout, goalDepths, layoutBounds, type Bounds } from "../domain/layout";
import { descendantIds } from "../domain/tree";
import type { Goal, Map } from "../domain/types";
import type { DailyCard } from "../domain/dailyView";
import type { ChildStats } from "./useGoalStats";
import { fitBoundsView, visibleCards, visibleEdges } from "./freeformView";
import { CELL, layoutToday } from "./todayLayout";
import { useViewGestures } from "./useViewGestures";
import { CLIP_MARGIN, computeVisible, zoomAt, type View, type Viewport } from "./viewMath";

/** Today's per-goal state, from useGoalStats over every goal. */
export interface TodayStats {
  stats: ReadonlyMap<string, ChildStats>;
  cards: ReadonlyMap<string, DailyCard>;
  doneOf: (g: Goal) => boolean;
}

export interface TodayGroup { map: Map; goals: Goal[] }

const CHECK_ICON = <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** Last viewport, kept for the life of the page like the map pages do. */
let viewMemory: View | null = null;

/** One Daily goal's branch, ready to draw in its own map mode. `fit` scales Free-form layout units into the island's cell. */
interface Island {
  goal: Goal; map: Map; sub: Goal[]; byId: ReadonlyMap<string, Goal>;
  mandala?: { index: ReadonlyMap<string, string> };
  freeform?: { layout: ReadonlyMap<string, { x: number; y: number }>; depths: ReadonlyMap<string, number>; bounds: Bounds; fit: number; dx: number; dy: number };
}

function buildIsland(goals: readonly Goal[], goal: Goal, map: Map): Island {
  const ids = new Set([goal.id, ...descendantIds(goals, goal.id)]);
  const sub = goals.filter((g) => ids.has(g.id));
  const byId = new globalThis.Map(sub.map((g) => [g.id, g]));
  if (map.mode !== "freeform") {
    const index = new globalThis.Map<string, string>();
    for (const g of sub) if (g.parentId !== null) index.set(`${g.parentId}:${g.slot}`, g.id);
    return { goal, map, sub, byId, mandala: { index } };
  }
  const layout = computeLayout(sub, goal.id);
  const depths = goalDepths(sub, goal.id);
  const bounds = layoutBounds(layout, depths);
  const bw = bounds.maxX - bounds.minX, bh = bounds.maxY - bounds.minY;
  const fit = Math.min(CELL / bw, CELL / bh, 3);
  return { goal, map, sub, byId, freeform: { layout, depths, bounds, fit, dx: (CELL - bw * fit) / 2, dy: (CELL - bh * fit) / 2 } };
}

function useStageSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Viewport | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((o) => (o && o.w === Math.round(r.width) && o.h === Math.round(r.height) ? o : { w: Math.round(r.width), h: Math.round(r.height) }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** The whole Today screen as one pan/zoom space: every due Daily goal is an island drawn as the map page draws it. */
export function TodayCanvas({ groups, goals, state, info, onToggle }: {
  groups: readonly TodayGroup[]; goals: readonly Goal[]; state: TodayStats; info: string; onToggle: (id: string) => void;
}) {
  const [stageRef, size] = useStageSize();
  const [view, setViewState] = useState<View | null>(viewMemory);
  const viewRef = useRef(view);
  const setView = useCallback((v: View) => { viewRef.current = v; viewMemory = v; setViewState(v); }, []);

  const built = useMemo(() => layoutToday(groups.map((g) => ({
    key: g.map.id, title: g.map.title, items: g.goals.map((goal) => buildIsland(goals, goal, g.map)),
  }))), [groups, goals]);
  const fit = useMemo(() => (size ? fitBoundsView(built.bounds, size) : null), [built.bounds, size]);
  const limits = useMemo(() => ({ min: (fit?.s ?? 0.01) * 0.5, max: 60 }), [fit]);
  const limitsRef = useRef(limits);
  limitsRef.current = limits;

  useEffect(() => { if (fit && !viewRef.current) setView(fit); }, [fit, setView]);
  useViewGestures(stageRef, true, () => viewRef.current, setView, () => limitsRef.current);

  const zoomButton = (k: number) => { if (size && viewRef.current) setView(zoomAt(viewRef.current, size.w / 2, size.h / 2, k, limits)); };

  const facts = (g: Goal, isl: Island) => {
    const text = g.text || (g.id === isl.map.rootGoalId ? isl.map.title : "");
    const st = state.stats.get(g.id);
    const card = state.cards.get(g.id);
    const isDone = state.doneOf(g);
    const status = isDone ? "done" : st && st.done > 0 ? "progress" : "none";
    return {
      isRoot: g.id === isl.goal.id, text, st, status, ratio: st ? st.done / st.total : 0,
      tappable: card?.kind === "check", checked: card?.kind === "check" && card.checked,
    };
  };
  const doneButton = (g: Goal, text: string, checked: boolean, btn: number, box: number): ReactNode => (
    <button
      type="button" className={`done-btn${checked ? " on" : ""}`} aria-pressed={checked}
      aria-label={checked ? `Uncheck "${text || "goal"}" for today` : `Check "${text || "goal"}" for today`}
      style={{ width: btn, height: btn }} onClick={() => onToggle(g.id)}
    >
      <span className="done-box" style={{ width: box, height: box }}>{checked && CHECK_ICON}</span>
    </button>
  );

  const visible = (x: number, y: number, v: View, vp: Viewport) => {
    const sx = v.x + x * v.s, sy = v.y + y * v.s, sz = CELL * v.s;
    return sx + sz > -CLIP_MARGIN && sy + sz > -CLIP_MARGIN && sx < vp.w + CLIP_MARGIN && sy < vp.h + CLIP_MARGIN;
  };

  return (
    <div className="canvas-screen today-screen">
      <header className="canvas-bar">
        <h1>Today<span className="today-info">{info}</span></h1>
        <button type="button" className="icon-btn" aria-label="Zoom out" onClick={() => zoomButton(1 / 2)}>−</button>
        <button type="button" className="icon-btn" aria-label="Zoom in" onClick={() => zoomButton(2)}>+</button>
        <button type="button" className="btn" onClick={() => fit && setView(fit)}>Reset view</button>
      </header>
      <div className="canvas-wrap">
        <div ref={stageRef} className="stage today-stage" aria-label="Today canvas" data-testid="stage">
          {size && view && built.labels.map((l) => (
            <div
              key={l.key} className="today-label"
              style={{ left: view.x + l.x * view.s, top: view.y + l.y * view.s, fontSize: Math.min(40, Math.max(12, 80 * view.s)) }}
            >{l.title}</div>
          ))}
          {size && view && built.islands.filter((p) => visible(p.x, p.y, view, size)).map((p) => {
            const isl = p.item;
            const common = { isl, view, vp: size, x: p.x, y: p.y, facts: (g: Goal) => facts(g, isl), doneButton };
            return isl.mandala
              ? <MandalaIsland key={isl.goal.id} {...common} />
              : <FreeformIsland key={isl.goal.id} {...common} />;
          })}
        </div>
      </div>
    </div>
  );
}

type Facts = (g: Goal) => { isRoot: boolean; text: string; st: ChildStats | undefined; status: string; ratio: number; tappable: boolean; checked: boolean };
interface IslandProps {
  isl: Island; view: View; vp: Viewport; x: number; y: number; facts: Facts;
  doneButton: (g: Goal, text: string, checked: boolean, btn: number, box: number) => ReactNode;
}

function MandalaIsland({ isl, view, vp, x, y, facts, doneButton }: IslandProps) {
  const lv: View = { x: view.x + x * view.s, y: view.y + y * view.s, s: view.s };
  const index = isl.mandala!.index;
  const cells = useMemo(
    () => computeVisible(isl.goal.id, (p, s) => index.get(`${p}:${s}`), lv, vp),
    [isl.goal.id, index, lv.x, lv.y, lv.s, vp.w, vp.h], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return (
    <>
      {cells.map((c) => {
        const g = c.goalId ? isl.byId.get(c.goalId) : undefined;
        const f = g ? facts(g) : null;
        const gap = Math.min(2, c.size * 0.02);
        const style: CSSProperties = { left: c.x + gap, top: c.y + gap, width: Math.max(0, c.w - 2 * gap), height: Math.max(0, c.h - 2 * gap) };
        const statusStyle = { "--ratio": `${Math.round((f?.ratio ?? 0) * 100)}%` } as CSSProperties;
        const status = f?.status ?? "none";
        if (c.kind === "block") {
          return <div key={c.key} className={`block${f?.text || c.center ? " filled" : ""} st-${status}`} style={{ ...style, ...statusStyle, borderRadius: Math.min(3, c.size / 4) }} />;
        }
        style.borderRadius = Math.min(10, c.size * 0.08);
        style.fontSize = Math.min(34, Math.max(10, c.size * 0.14));
        style.padding = Math.min(12, c.size * 0.05);
        style.borderWidth = status === "none" ? 1 : Math.min(4, Math.max(2, c.size * 0.03));
        const btn = Math.min(44, c.size * 0.4);
        const showBtn = c.showText && !!g;
        if (showBtn) { style.paddingTop = btn * 0.9; style.paddingBottom = btn * 0.5; }
        return (
          <div
            key={c.key}
            className={`cell${c.center ? " center" : ""}${c.goalId ? "" : " empty"}${g?.color ? " has-fill" : ""} st-${status}`}
            style={{ ...style, ...statusStyle, ...(g?.color ? { "--fill": `var(--fill-${g.color})` } : {}) } as CSSProperties}
          >
            {c.showText && f && <span className={f.text ? "label" : "add"}>{f.text}</span>}
            {showBtn && f!.tappable && doneButton(g!, f!.text, f!.checked, btn, btn * 0.6)}
            {showBtn && f!.st && (
              <span className="progress-label" style={{ fontSize: Math.min(20, Math.max(9, c.size * 0.1)) }}>{f!.st.done}/{f!.st.total}</span>
            )}
          </div>
        );
      })}
    </>
  );
}

const fontFor = (h: number) => Math.min(34, Math.max(8, h / 4.5));
const linesFor = (h: number) => Math.max(1, Math.min(3, Math.floor((h * 0.78) / (fontFor(h) * 1.15))));

function FreeformIsland({ isl, view, vp, x, y, facts, doneButton }: IslandProps) {
  const { layout, depths, bounds, fit, dx, dy } = isl.freeform!;
  const lv: View = { s: view.s * fit, x: view.x + (x + dx - bounds.minX * fit) * view.s, y: view.y + (y + dy - bounds.minY * fit) * view.s };
  const cards = useMemo(() => visibleCards(layout, lv, vp, depths), [layout, depths, lv.x, lv.y, lv.s, vp.w, vp.h]); // eslint-disable-line react-hooks/exhaustive-deps
  const edgePaths = useMemo(() => {
    const pairs: (readonly [string, string])[] = [];
    for (const g of isl.sub) if (g.parentId !== null && layout.has(g.id) && layout.has(g.parentId)) pairs.push([g.parentId, g.id]);
    const by = new globalThis.Map<number, string>();
    for (const e of visibleEdges(pairs, layout, lv, vp, depths)) by.set(e.k, (by.get(e.k) ?? "") + `M${e.x1.toFixed(1)} ${e.y1.toFixed(1)}L${e.x2.toFixed(1)} ${e.y2.toFixed(1)}`);
    return [...by].sort((a, b) => b[0] - a[0]);
  }, [isl.sub, layout, depths, lv.x, lv.y, lv.s, vp.w, vp.h]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <svg className="ff-edges" width={vp.w} height={vp.h} aria-hidden="true">
        {edgePaths.map(([k, d]) => <path key={k} d={d} style={{ strokeWidth: Math.max(0.5, 2 * k) }} />)}
      </svg>
      {cards.map((c) => {
        const g = isl.byId.get(c.id);
        if (!g) return null;
        const f = facts(g);
        const btn = Math.min(44, c.h * 0.4);
        const showBtn = c.showText;
        const roomy = c.h >= 64;
        const style = {
          left: c.x, top: c.y, width: c.w, height: c.h, fontSize: fontFor(c.h), "--k": c.k,
          paddingLeft: showBtn && roomy ? btn * 0.9 : showBtn ? c.h * 0.2 : Math.min(8, c.h * 0.12),
          paddingRight: showBtn && roomy ? c.h * 0.95 + btn * 0.9 : showBtn ? c.h * 0.95 + c.h * 0.1 : Math.min(8, c.h * 0.12),
          paddingBottom: showBtn && f.st ? Math.min(20, Math.max(9, c.h * 0.16)) * 1.1 : undefined,
          "--ratio": `${Math.round(f.ratio * 100)}%`,
          ...(g.color ? { "--fill": `var(--fill-${g.color})` } : {}),
        } as CSSProperties;
        if (c.kind === "block") return <div key={c.id} className={`ff-block${f.isRoot ? " root" : ""} st-${f.status}`} style={style} />;
        return (
          <div key={c.id} className={`ff-card${f.isRoot ? " root" : ""}${g.color ? " has-fill" : ""} st-${f.status}`} style={style}>
            {c.showText && <span className={g.text ? "ff-label" : "ff-label placeholder"} style={{ WebkitLineClamp: linesFor(c.h) }}>{f.text}</span>}
            {showBtn && f.tappable && doneButton(g, f.text, f.checked, c.h, c.h * 0.72)}
            {showBtn && f.st && <span className="progress-label" style={{ fontSize: Math.min(20, Math.max(9, c.h * 0.16)) }}>{f.st.done}/{f.st.total}</span>}
          </div>
        );
      })}
    </>
  );
}
