import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { Repository } from "../data/repository";
import { isOverdue } from "../domain/due";
import { descendantIds } from "../domain/tree";
import { clearPins, collapsedRollups, moveSubtree, newFreeformChild, planDelete, setCollapsed } from "../domain/freeform";
import { newId } from "../domain/id";
import { CARD_H, computeLayout, depthScale, goalDepths, layoutBounds, type Point } from "../domain/layout";
import { recomputeFrom, toggleDone } from "../domain/progress";
import type { Goal, Map } from "../domain/types";
import { CellEditor } from "./CanvasScreen";
import { DetailsSheet } from "./DetailsSheet";
import { Dialog } from "./Dialog";
import { useConvert, type ConvertUndo } from "./useConvert";
import { addHandleCenter, fitBoundsView, freeformLimits, hitCard, visibleCards, visibleEdges } from "./freeformView";
import { useGoalStats } from "./useGoalStats";
import { navigate, routeHref } from "./useRoute";
import { useDaily } from "./useDaily";
import { useToday } from "./useToday";
import { useViewGestures } from "./useViewGestures";
import { TEXT_PX, zoomAt, type View, type Viewport } from "./viewMath";

/** Last viewport per map, kept for the life of the page. */
const viewMemory = new globalThis.Map<string, View>();

/** A goal open in the in-place editor; `draft` goals are only stored once they get text. */
interface Editing { goalId: string; draft: boolean }

/** Free-form canvas: radial Layout, connectors in one SVG layer, DOM cards. Tap selects; + adds a child. */

export function FreeformCanvasScreen({ repo, mapId, onConverted }: {
  repo: Repository; mapId: string; onConverted?: (undo: ConvertUndo, to: Map["mode"]) => void;
}) {
  const [map, setMap] = useState<Map | null | undefined>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [size, setSize] = useState<Viewport | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  /** A Goal lifted by long-press: its screen-space drag offset, until release. */
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const today = useToday();
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const stageRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View | null>(null);
  const rafRef = useRef(0);

  useEffect(() => {
    let live = true;
    setMap(null);
    setGoals([]);
    setSelectedId(null); setEditing(null); setDetailsId(null); setMenuOpen(false); setDrag(null);
    viewRef.current = viewMemory.get(mapId) ?? null;
    Promise.all([repo.getMap(mapId), repo.listGoals(mapId)])
      .then(([m, g]) => { if (live) { setMap(m); setGoals(g); } })
      .catch((e) => { if (live) { setMap(undefined); setError(String(e?.message ?? e)); } });
    return () => { live = false; };
  }, [repo, mapId]);

  const rootId = map?.rootGoalId;
  const baseLayout = useMemo(() => (rootId ? computeLayout(goals, rootId) : new globalThis.Map<string, Point>()), [goals, rootId]);
  const dragIds = useMemo(() => (drag ? new Set([drag.id, ...descendantIds(goals, drag.id)]) : null), [goals, drag?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  /** While dragging, the lifted Goal and its subtree are drawn shifted by the same offset. */
  const layout = useMemo(() => {
    const v = viewRef.current;
    if (!drag || !dragIds || !v) return baseLayout;
    const out = new globalThis.Map(baseLayout);
    for (const id of dragIds) { const p = baseLayout.get(id); if (p) out.set(id, { x: p.x + drag.dx / v.s, y: p.y + drag.dy / v.s }); }
    return out;
  }, [baseLayout, drag, dragIds]);
  const byId = useMemo(() => new globalThis.Map(goals.map((g) => [g.id, g])), [goals]);
  const pairs = useMemo(() => {
    const out: (readonly [string, string])[] = [];
    for (const g of goals) if (g.parentId !== null && layout.has(g.id) && layout.has(g.parentId)) out.push([g.parentId, g.id]);
    return out;
  }, [goals, layout]);
  const hasKids = useMemo(() => new Set(goals.flatMap((g) => (g.parentId ? [g.parentId] : []))), [goals]);
  /** Depth of every Goal: its card (and everything drawn on it) scales with it. */
  const depths = useMemo(() => (rootId ? goalDepths(goals, rootId) : new globalThis.Map<string, number>()), [goals, rootId]);
  const bounds = useMemo(() => layoutBounds(baseLayout, depths), [baseLayout, depths]);
  const daily = useDaily(repo, goals, fail);
  const { stats: childStats, cards: dailyCards, doneOf } = useGoalStats(goals, daily.snapshot, today);
  /** A collapsed Goal reports done/total over ALL its descendants, hidden ones included. */
  const stats = useMemo(() => {
    const roll = collapsedRollups(goals, doneOf);
    return roll.size ? new globalThis.Map([...childStats, ...roll]) : childStats;
  }, [childStats, goals, doneOf]);

  const requestRender = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => { rafRef.current = 0; redraw(); });
  }, []);
  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);
  const setView = useCallback((v: View) => { viewRef.current = v; viewMemory.set(mapId, v); requestRender(); }, [mapId, requestRender]);

  const loaded = map != null;
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((o) => (o && o.w === r.width && o.h === r.height ? o : { w: r.width, h: r.height }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loaded]);

  if (size && loaded && !viewRef.current) { viewRef.current = fitBoundsView(bounds, size); viewMemory.set(mapId, viewRef.current); }
  const view = viewRef.current;

  const boundsRef = useRef(bounds), sizeRef = useRef(size);
  boundsRef.current = bounds; sizeRef.current = size;
  const cards = useMemo(() => (view && size ? visibleCards(layout, view, size, depths) : []), [layout, depths, view?.x, view?.y, view?.s, size]); // eslint-disable-line react-hooks/exhaustive-deps
  const edges = useMemo(() => (view && size ? visibleEdges(pairs, layout, view, size, depths) : []), [pairs, layout, depths, view?.x, view?.y, view?.s, size]); // eslint-disable-line react-hooks/exhaustive-deps
  /** One SVG path per depth scale, so each connector's stroke scales with the Goal it leads to. */
  const edgePaths = useMemo(() => {
    const by = new globalThis.Map<number, string>();
    for (const e of edges) by.set(e.k, (by.get(e.k) ?? "") + `M${e.x1.toFixed(1)} ${e.y1.toFixed(1)}L${e.x2.toFixed(1)} ${e.y2.toFixed(1)}`);
    return [...by].sort((a, b) => b[0] - a[0]);
  }, [edges]);

  const patchGoals = (changed: readonly Goal[]) => {
    const by = new globalThis.Map(changed.map((c) => [c.id, c]));
    setGoals((all) => all.map((x) => by.get(x.id) ?? x));
  };

  /** Adds an empty child (draft) under `parentId` and opens it for text; stored once it has text. */
  const addChild = (parentId: string) => {
    if (editing) return;
    const child = newFreeformChild(goals, parentId, mapId, newId(), Date.now());
    if (!child) return;
    // A collapsed parent opens first, so the new child is laid out and visible.
    const open = setCollapsed(goals, parentId, false, Date.now());
    const base = open.length ? goals.map((g) => (g.id === parentId ? open[0] : g)) : goals;
    if (open.length) repo.saveGoals(open).catch(fail);
    setGoals([...base, child]);
    setEditing({ goalId: child.id, draft: true });
    // Bring the new card into view at a readable size.
    const v = viewRef.current, p = rootId ? computeLayout([...base, child], rootId).get(child.id) : undefined;
    if (v && size && p) {
      const ch = CARD_H * depthScale((depths.get(parentId) ?? 0) + 1);
      const s = Math.min(8, Math.max(v.s, (TEXT_PX * 1.6) / ch));
      const sx = v.x + p.x * v.s, sy = v.y + p.y * v.s, m = 40 + (ch * v.s) / 2;
      const fits = s === v.s && sx > m && sx < size.w - m && sy > m && sy < size.h - m;
      if (!fits) setView({ s, x: size.w / 2 - p.x * s, y: size.h / 2 - p.y * s });
    }
  };

  const commitEdit = (e: Editing, raw: string) => {
    setEditing(null);
    const text = raw.trim();
    const now = Date.now();
    const g = byId.get(e.goalId);
    if (!g) return;
    if (!e.draft) {
      if (g.text === text) return;
      const next = { ...g, text, updatedAt: now };
      patchGoals([next]);
      repo.saveGoal(next).catch(fail);
      return;
    }
    if (!text) { setGoals((all) => all.filter((x) => x.id !== g.id)); return; }
    const goal = { ...g, text };
    const withNew = goals.map((x) => (x.id === g.id ? goal : x));
    // A new (undone) child can un-complete its done ancestors.
    const fixed = recomputeFrom(withNew, g.parentId ?? "", now);
    const parent = g.parentId ? byId.get(g.parentId) : undefined;
    const reopened = parent?.collapsed ? [{ ...parent, collapsed: false, updatedAt: now }] : [];
    const fixedIds = new Set(fixed.map((f) => f.id));
    const saves = [goal, ...fixed, ...reopened.filter((r) => !fixedIds.has(r.id))];
    patchGoals(saves);
    repo.saveGoals(saves).catch(fail);
  };

  const toggle = (id: string) => {
    const changed = toggleDone(goals, id, Date.now());
    if (changed.length === 0) return;
    patchGoals(changed);
    repo.saveGoals(changed).catch(fail);
  };
  const saveDetails = (next: Goal) => { patchGoals([next]); repo.saveGoals([next]).catch(fail); };
  const deleteGoal = (id: string) => {
    const plan = planDelete(goals, id, Date.now());
    if (!plan) return;
    const gone = new Set(plan.ids);
    const by = new globalThis.Map(plan.fixed.map((f) => [f.id, f]));
    setGoals((all) => all.filter((x) => !gone.has(x.id)).map((x) => by.get(x.id) ?? x));
    setSelectedId((cur) => (cur && gone.has(cur) ? null : cur));
    repo.deleteGoals(plan.ids).then(() => (plan.fixed.length ? repo.saveGoals(plan.fixed) : undefined)).catch(fail);
  };

  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const tapRef = useRef({ selectedId, editing });
  tapRef.current = { selectedId, editing };
  const onTap = (x: number, y: number) => {
    if (tapRef.current.editing) return;
    const id = hitCard(cardsRef.current, x, y);
    const card = cardsRef.current.find((c) => c.id === id);
    if (!id || !card) { setSelectedId(null); return; }
    if (id === tapRef.current.selectedId && card.showText) setEditing({ goalId: id, draft: false });
    else setSelectedId(id);
  };
  const liftRef = useRef({ goals, baseLayout });
  liftRef.current = { goals, baseLayout };
  const lift = useMemo(() => ({
    hit: (x: number, y: number) => (tapRef.current.editing ? null : hitCard(cardsRef.current, x, y)),
    start: (id: string) => { setSelectedId(id); setDrag({ id, dx: 0, dy: 0 }); },
    move: (id: string, dx: number, dy: number) => setDrag({ id, dx, dy }),
    cancel: () => setDrag(null),
    end: (id: string, dx: number, dy: number, dragged: boolean) => {
      setDrag(null);
      if (!dragged) { setDetailsId(id); return; }
      const s = viewRef.current?.s ?? 1;
      const changed = moveSubtree(liftRef.current.goals, liftRef.current.baseLayout, id, dx / s, dy / s, Date.now());
      if (changed.length === 0) return;
      patchGoals(changed);
      repo.saveGoals(changed).catch(fail);
    },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useViewGestures(
    stageRef, loaded, () => viewRef.current, setView,
    () => (sizeRef.current ? freeformLimits(boundsRef.current, sizeRef.current) : { min: 0.001, max: 8 }),
    onTap, lift,
  );

  // Close the editor (saving) if its card scrolls away or becomes too small.
  const editCard = editing ? cards.find((c) => c.id === editing.goalId && c.showText) : undefined;
  const editDraft = useRef("");
  useEffect(() => {
    if (editing && !editCard) commitEdit(editing, editDraft.current);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedCard = selectedId ? cards.find((c) => c.id === selectedId) : undefined;
  const selectedGoal = selectedId ? byId.get(selectedId) : undefined;
  const handleR = selectedCard ? Math.min(22, Math.max(10, selectedCard.h * 0.3)) : 0;
  const handle = selectedCard && selectedGoal
    ? addHandleCenter(selectedCard, selectedGoal.parentId ? layout.get(selectedGoal.parentId) ?? null : null, layout.get(selectedGoal.id) ?? { x: 0, y: 0 }, handleR)
    : null;
  const unpin = (id: string | null) => {
    const changed = clearPins(goals, Date.now(), id ?? undefined);
    if (changed.length === 0) return;
    patchGoals(changed);
    repo.saveGoals(changed).catch(fail);
  };
  const toggleCollapse = (id: string, collapsed: boolean) => {
    const changed = setCollapsed(goals, id, collapsed, Date.now());
    if (changed.length === 0) return;
    patchGoals(changed);
    repo.saveGoals(changed).catch(fail);
  };
  /** Selects a Goal and centers it, opening any collapsed ancestors so it is drawn. */
  const jumpTo = (id: string) => {
    if (!rootId) return;
    const opened: Goal[] = [];
    for (let g = byId.get(id)?.parentId; g; g = byId.get(g)?.parentId) {
      const a = byId.get(g);
      if (a?.collapsed) opened.push({ ...a, collapsed: false, updatedAt: Date.now() });
    }
    const next = opened.length ? goals.map((g) => opened.find((o) => o.id === g.id) ?? g) : goals;
    if (opened.length) { patchGoals(opened); repo.saveGoals(opened).catch(fail); }
    setSelectedId(id); setEditing(null); setDetailsId(null);
    const p = computeLayout(next, rootId).get(id), v = viewRef.current;
    if (p && v && size) { const s = Math.min(8, Math.max(v.s, (TEXT_PX * 1.6) / (CARD_H * depthScale(depths.get(id) ?? 0)))); setView({ s, x: size.w / 2 - p.x * s, y: size.h / 2 - p.y * s }); }
  };
  const convert = useConvert({ repo, map, goals, onConverted: (u, to) => onConverted?.(u, to), onJump: jumpTo, onError: fail });
  const detailsGoal = detailsId ? byId.get(detailsId) : undefined;
  const resetView = () => { if (size) setView(fitBoundsView(bounds, size)); };
  const zoomButton = (k: number) => {
    const v = viewRef.current;
    if (v && size) setView(zoomAt(v, size.w / 2, size.h / 2, k, freeformLimits(bounds, size)));
  };
  const title = map === null ? "" : map ? map.title : "Map not found";
  /** Text size follows the card's own on-screen height (a quarter of it), within a readable range. */
  const fontFor = (h: number) => Math.min(34, Math.max(8, h / 4.5));
  const linesFor = (h: number) => Math.max(1, Math.min(3, Math.floor((h * 0.78) / (fontFor(h) * 1.15))));

  return (
    <main className="canvas-screen">
      <header className="canvas-bar">
        <button type="button" className="icon-btn" aria-label="Back" onClick={() => navigate(routeHref.home)}>←</button>
        <h1>{title}</h1>
        <button type="button" className="icon-btn" aria-label="Zoom out" onClick={() => zoomButton(1 / 2)}>−</button>
        <button type="button" className="icon-btn" aria-label="Zoom in" onClick={() => zoomButton(2)}>+</button>
        <button type="button" className="btn" onClick={resetView}>Reset view</button>
        <button type="button" className="icon-btn" aria-label="Map menu" onClick={() => setMenuOpen(true)}>⋯</button>
      </header>
      {error && <div className="banner" role="alert">Could not load: {error}</div>}
      {map === undefined && <section className="empty"><p>This map no longer exists.</p></section>}
      {map && (
        <div className="canvas-wrap">
          <div ref={stageRef} className="stage ff-stage" aria-label={`${map.title} canvas`} data-testid="stage">
            {size && (
              <svg className="ff-edges" width={size.w} height={size.h} aria-hidden="true">
                {edgePaths.map(([k, d]) => <path key={k} d={d} style={{ strokeWidth: Math.max(0.5, 2 * k) }} />)}
              </svg>
            )}
            {cards.map((c) => {
              const g = byId.get(c.id);
              if (!g) return null;
              const isRoot = c.id === rootId;
              const text = g.text || (isRoot ? map.title : "");
              const st = stats.get(c.id);
              const card = dailyCards.get(g.id);
              const isDone = doneOf(g);
              const overdue = isOverdue(g.dueDate, isDone, today);
              const status = isDone ? "done" : overdue ? "overdue" : st && st.done > 0 ? "progress" : "none";
              const ratio = st ? st.done / st.total : 0;
              const btn = Math.min(44, c.h * 0.4);
              const showBtn = c.showText && editing?.goalId !== c.id;
              const showDone = showBtn && card?.kind !== "idle" && card?.kind !== "progress";
              const dailyChecked = card?.kind === "check" && card.checked;
              const roomy = c.h >= 64;
              const style = {
                left: c.x, top: c.y, width: c.w, height: c.h,
                fontSize: fontFor(c.h), "--k": c.k,
                paddingLeft: showBtn && roomy ? btn * 0.9 : showBtn ? c.h * 0.2 : Math.min(8, c.h * 0.12),
                paddingRight: showBtn && roomy ? c.h * 0.95 + btn * 0.9 : showBtn ? c.h * 0.95 + c.h * 0.1 : Math.min(8, c.h * 0.12),
                paddingBottom: showBtn && st ? Math.min(20, Math.max(9, c.h * 0.16)) * 1.1 : undefined,
                "--ratio": `${Math.round(ratio * 100)}%`,
                ...(g.color ? { "--fill": `var(--fill-${g.color})` } : {}),
              } as React.CSSProperties;
              if (c.kind === "block") {
                return <div key={c.id} className={`ff-block${isRoot ? " root" : ""} st-${status}`} style={style} />;
              }
              const badgeFont = Math.min(16, Math.max(10, c.h * 0.16));
              return (
                <div
                  key={c.id}
                  className={`ff-card${drag?.id === c.id ? " lifted" : ""}${isRoot ? " root" : ""}${g.color ? " has-fill" : ""}${selectedId === c.id ? " selected" : ""}${g.collapsed ? " collapsed" : ""} st-${status}`}
                  style={style} data-id={c.id}
                >
                  {c.showText && editing?.goalId !== c.id && <span className={g.text ? "ff-label" : "ff-label placeholder"} style={{ WebkitLineClamp: linesFor(c.h) }}>{text}</span>}
                  {showDone && (
                    <button
                      type="button" className={`done-btn${isDone ? " on" : ""}`} aria-pressed={isDone}
                      aria-label={card ? (dailyChecked ? `Uncheck "${text || "goal"}" for today` : `Check "${text || "goal"}" for today`) : isDone ? `Mark "${text || "goal"}" not done` : `Mark "${text || "goal"}" done`}
                      style={{ width: c.h, height: c.h }} onClick={() => (card ? daily.toggleCheck(g.id, today) : toggle(g.id))}
                    >
                      <span className="done-box" style={{ width: c.h * 0.72, height: c.h * 0.72 }}>
                        {isDone && <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                      </span>
                    </button>
                  )}
                  {showBtn && roomy && (
                    <button
                      type="button" className="details-btn" aria-label={`Details for "${text || "goal"}"`}
                      style={{ width: btn * 0.8, height: btn * 0.8, fontSize: btn * 0.6, right: c.h * 0.95 }} onClick={() => setDetailsId(g.id)}
                    >⋯</button>
                  )}
                  {showBtn && roomy && (g.collapsed || hasKids.has(g.id)) && (
                    <button
                      type="button" className="collapse-btn" aria-expanded={!g.collapsed}
                      aria-label={`${g.collapsed ? "Expand" : "Collapse"} "${text || "goal"}"`}
                      style={{ width: btn * 0.8, height: btn * 0.8, fontSize: btn * 0.6 }}
                      onClick={() => toggleCollapse(g.id, !g.collapsed)}
                    ><span aria-hidden="true">{g.collapsed ? "▸" : "▾"}</span></button>
                  )}
                  {showBtn && roomy && overdue && (
                    <span className="overdue-badge" role="status" aria-label="Overdue" title="Overdue" style={{ fontSize: badgeFont }}><span aria-hidden="true">⚠</span></span>
                  )}
                  {showBtn && st && (
                    <span className="progress-label" style={{ fontSize: Math.min(20, Math.max(9, c.h * 0.16)) }}>{st.done}/{st.total}</span>
                  )}
                </div>
              );
            })}
            {selectedCard && selectedCard.showText && !editing && handle && (
              <button
                type="button" className="ff-add" aria-label="Add child goal"
                style={{ left: handle.x - handleR, top: handle.y - handleR, width: handleR * 2, height: handleR * 2, fontSize: handleR * 1.1 }}
                onClick={() => addChild(selectedCard.id)}
              >+</button>
            )}
            {editing && editCard && (
              <CellEditor
                key={editing.goalId} cell={{ ...editCard, size: editCard.h }} font={fontFor(editCard.h)}
                initial={byId.get(editing.goalId)?.text ?? ""}
                placeholder={editing.goalId === rootId ? map.title : ""}
                onDraft={(v) => { editDraft.current = v; }}
                onCommit={(v) => commitEdit(editing, v)}
                onCancel={() => { if (editing.draft) setGoals((all) => all.filter((x) => x.id !== editing.goalId)); setEditing(null); }}
              />
            )}
          </div>
          {menuOpen && (
            <Dialog title="Map menu" onClose={() => setMenuOpen(false)}>
              <div className="stack">
                <p>Re-layout clears every pinned position so all Goals are placed automatically again.</p>
                <button type="button" className="btn" disabled={!goals.some((g) => g.pinned)} onClick={() => { unpin(null); setMenuOpen(false); }}>Re-layout</button>
                <p>A Mandala keeps at most 8 children per Goal, each in a numbered Slot.</p>
                <button type="button" className="btn" onClick={() => { setMenuOpen(false); convert.start(); }}>Convert to Mandala</button>
              </div>
              <div className="row"><button type="button" className="btn" onClick={() => setMenuOpen(false)}>Close</button></div>
            </Dialog>
          )}
          {convert.dialogs}
          {detailsGoal && (
            <DetailsSheet
              key={detailsGoal.id} goal={detailsGoal} onSave={saveDetails}
              onClose={() => setDetailsId(null)}
              daily={daily.schedule ? { today, schedule: daily.schedule, onSchedule: daily.saveSchedule } : undefined}
              onToggleCollapse={hasKids.has(detailsGoal.id) ? () => toggleCollapse(detailsGoal.id, !detailsGoal.collapsed) : undefined}
              onUnpin={detailsGoal.pinned ? () => unpin(detailsGoal.id) : undefined}
              onDelete={detailsGoal.parentId !== null ? () => deleteGoal(detailsGoal.id) : undefined}
              deleteCount={1 + descendantIds(goals, detailsGoal.id).length}
            />
          )}
        </div>
      )}
    </main>
  );
}
