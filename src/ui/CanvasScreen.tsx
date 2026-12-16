import { newId } from "../domain/id";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { Repository } from "../data/repository";
import { isOverdue } from "../domain/due";
import { recomputeFrom, toggleDone } from "../domain/progress";
import { moveGoal } from "../domain/move";
import { planDelete } from "../domain/freeform";
import { descendantIds } from "../domain/tree";
import { MAX_CHILDREN, childrenOf } from "../domain/tree";
import type { Goal, Map } from "../domain/types";
import { DetailsSheet } from "./DetailsSheet";
import { Dialog } from "./Dialog";
import { useConvert, type ConvertUndo } from "./useConvert";
import { navigate, routeHref } from "./useRoute";
import { useGoalStats } from "./useGoalStats";
import { useDaily } from "./useDaily";
import { useToday } from "./useToday";
import {
  computeVisible, fitView, hitTest, panBy, pinchView, zoomAt,
  type View, type Viewport, type VisibleCell,
} from "./viewMath";

/** Last viewport per map, kept for the life of the page. */
const viewMemory = new globalThis.Map<string, View>();

const TAP_SLOP = 8;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_DIST = 30;
const SINGLE_TAP_DELAY = DOUBLE_TAP_MS - 20;
const DOUBLE_TAP_ZOOM = 3;
const ZOOM_ANIM_MS = 180;
const LONG_PRESS_MS = 500;

/** A cell lifted by long-press. `dragging` once it moved past the slop. */
interface Lift { id: string; ox: number; oy: number; x: number; y: number; dragging: boolean; target: string | null }

/** Where a visible cell sits in its parent's ring: a ring cell, or the centre of an expanded goal. */
function ringOf(c: VisibleCell, byId: globalThis.Map<string, Goal>): { parentId: string; slot: number } | null {
  if (c.parentId !== null && c.slot !== null) return { parentId: c.parentId, slot: c.slot };
  const g = c.goalId ? byId.get(c.goalId) : undefined;
  return g && g.parentId !== null ? { parentId: g.parentId, slot: g.slot } : null;
}

interface Editing {
  key: string;
  goalId: string | null;
  parentId: string | null;
  slot: number | null;
  initial: string;
}

export function CanvasScreen({ repo, mapId, onConverted }: {
  repo: Repository; mapId: string; onConverted?: (undo: ConvertUndo, to: Map["mode"]) => void;
}) {
  const [map, setMap] = useState<Map | undefined | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [size, setSize] = useState<Viewport | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const today = useToday();
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  const liftRef = useRef<Lift | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View | null>(null);
  const rafRef = useRef(0);

  useEffect(() => {
    let live = true;
    setMap(null);
    setGoals([]);
    viewRef.current = viewMemory.get(mapId) ?? null;
    Promise.all([repo.getMap(mapId), repo.listGoals(mapId)])
      .then(([m, g]) => { if (live) { setMap(m); setGoals(g); } })
      .catch((e) => { if (live) { setMap(undefined); setError(String(e?.message ?? e)); } });
    return () => { live = false; };
  }, [repo, mapId]);

  const { byId, index } = useMemo(() => {
    const byId = new globalThis.Map<string, Goal>();
    const index = new globalThis.Map<string, string>();
    for (const g of goals) {
      byId.set(g.id, g);
      if (g.parentId !== null) index.set(`${g.parentId}:${g.slot}`, g.id);
    }
    return { byId, index };
  }, [goals]);
  const daily = useDaily(repo, goals, fail);
  const { stats, cards: dailyCards, doneOf } = useGoalStats(goals, daily.snapshot, today);
  const lookup = useCallback((p: string, s: number) => index.get(`${p}:${s}`), [index]);
  const lookupRef = useRef(lookup);
  lookupRef.current = lookup;

  const requestRender = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => { rafRef.current = 0; redraw(); });
  }, []);
  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const setView = useCallback((v: View) => {
    viewRef.current = v;
    viewMemory.set(mapId, v);
    requestRender();
  }, [mapId, requestRender]);

  const loaded = map != null;
  const editingRef = useRef<Editing | null>(null);
  editingRef.current = editing;
  const measureRef = useRef<() => void>(() => {});
  // Track the stage size.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      // The soft keyboard shrinks the stage; re-measuring mid-edit would cull the cell under the keyboard and close the editor.
      if (editingRef.current) return;
      const r = el.getBoundingClientRect();
      setSize((o) => (o && o.w === r.width && o.h === r.height ? o : { w: r.width, h: r.height }));
    };
    measureRef.current = measure;
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loaded]);

  if (size && !viewRef.current) { viewRef.current = fitView(size); viewMemory.set(mapId, viewRef.current); }

  const rootId = map?.rootGoalId;
  const view = viewRef.current;
  const cells: VisibleCell[] = useMemo(
    () => (rootId && view && size ? computeVisible(rootId, lookup, view, size) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rootId, lookup, view?.x, view?.y, view?.s, size],
  );
  const cellsRef = useRef(cells);
  cellsRef.current = cells;

  // ---- editing -----------------------------------------------------------
  // Catch up on any resize that happened while editing.
  useEffect(() => { if (!editing) measureRef.current(); }, [editing]);

  const openEditor = useCallback((c: VisibleCell) => {
    const g = c.goalId ? byId.get(c.goalId) : undefined;
    setEditing({ key: c.key, goalId: c.goalId, parentId: c.parentId, slot: c.slot, initial: g?.text ?? "" });
  }, [byId]);

  const commitEdit = useCallback((e: Editing, raw: string) => {
    setEditing(null);
    const text = raw.trim();
    const now = Date.now();
    if (e.goalId) {
      const g = byId.get(e.goalId);
      if (!g || g.text === text) return;
      const next = { ...g, text, updatedAt: now };
      setGoals((all) => all.map((x) => (x.id === g.id ? next : x)));
      repo.saveGoal(next).catch(fail);
    } else if (text && e.parentId !== null && e.slot !== null) {
      const siblings = childrenOf(goals, e.parentId);
      if (siblings.length >= MAX_CHILDREN || siblings.some((s) => s.slot === e.slot)) return;
      const goal: Goal = {
        id: newId(), mapId, parentId: e.parentId, text, slot: e.slot,
        x: 0, y: 0, done: false, notes: "", createdAt: now, updatedAt: now,
      };
      // A new (undone) child can un-complete its done ancestors.
      const withNew = [...goals, goal];
      const fixed = recomputeFrom(withNew, e.parentId, now);
      const fixedById = new globalThis.Map(fixed.map((f) => [f.id, f]));
      setGoals(withNew.map((x) => fixedById.get(x.id) ?? x));
      repo.saveGoals([goal, ...fixed]).catch(fail);
    }
  }, [byId, goals, mapId, repo]);

  const toggle = useCallback((id: string) => {
    const changed = toggleDone(goals, id, Date.now());
    if (changed.length === 0) return;
    const by = new globalThis.Map(changed.map((c) => [c.id, c]));
    setGoals((all) => all.map((x) => by.get(x.id) ?? x));
    repo.saveGoals(changed).catch(fail);
  }, [goals, repo]);

  const saveDetails = useCallback((next: Goal) => {
    setGoals((all) => all.map((x) => (x.id === next.id ? next : x)));
    repo.saveGoals([next]).catch(fail);
  }, [repo]);
  const deleteGoal = useCallback((id: string) => {
    const plan = planDelete(goals, id, Date.now());
    if (!plan) return;
    const gone = new Set(plan.ids);
    const by = new globalThis.Map(plan.fixed.map((f) => [f.id, f]));
    setGoals((all) => all.filter((x) => !gone.has(x.id)).map((x) => by.get(x.id) ?? x));
    repo.deleteGoals(plan.ids).then(() => (plan.fixed.length ? repo.saveGoals(plan.fixed) : undefined)).catch(fail);
  }, [goals, repo]);
  const moveTo = useCallback((id: string, parentId: string, slot: number) => {
    const changed = moveGoal(goals, id, parentId, slot, Date.now());
    if (changed.length === 0) return;
    const by = new globalThis.Map(changed.map((c) => [c.id, c]));
    setGoals((all) => all.map((x) => by.get(x.id) ?? x));
    repo.saveGoals(changed).catch(fail);
  }, [goals, repo]);
  const moveToRef = useRef(moveTo);
  moveToRef.current = moveTo;
  const byIdRef = useRef(byId);
  byIdRef.current = byId;
  const openDetailsRef = useRef((id: string) => setDetailsId(id));

  // Close the editor (saving) if its cell scrolls away or becomes too small.
  const editCell = editing ? cells.find((c) => c.key === editing.key && c.showText) : undefined;
  const editDraft = useRef("");
  useEffect(() => {
    if (editing && !editCell) commitEdit(editing, editDraft.current);
  }, [editing, editCell, commitEdit]);

  // ---- gestures ----------------------------------------------------------
  const openEditorRef = useRef(openEditor);
  openEditorRef.current = openEditor;
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !loaded) return;
    const pointers = new globalThis.Map<number, [number, number]>();
    let moved = 0, multi = false;
    let last: { t: number; x: number; y: number } | null = null;
    let pending = 0, anim = 0;
    const local = (e: { clientX: number; clientY: number }): [number, number] => {
      const r = el.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const cur = () => viewRef.current;
    const stopAnim = () => { cancelAnimationFrame(anim); anim = 0; };

    const animateZoom = (px: number, py: number, k: number) => {
      const from = cur();
      if (!from) return;
      const t0 = performance.now();
      stopAnim();
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / ZOOM_ANIM_MS);
        const e = 1 - (1 - t) * (1 - t);
        setView(zoomAt(from, px, py, k ** e));
        anim = t < 1 ? requestAnimationFrame(step) : 0;
      };
      anim = requestAnimationFrame(step);
    };

    const onDoneBtn = (e: Event) => e.target instanceof Element && e.target.closest("[data-done-btn],[data-details-btn]") !== null;
    let pressTimer = 0;
    const endLift = () => { if (liftRef.current) { liftRef.current = null; requestRender(); } };
    /** The drop target under the pointer: same parent as the lifted goal, other slot. */
    const dropTarget = (lift: Lift, px: number, py: number) => {
      const me = byIdRef.current.get(lift.id);
      const hit = hitTest(cellsRef.current, px, py);
      const ring = hit && ringOf(hit, byIdRef.current);
      if (!me || !hit || !ring || ring.parentId !== me.parentId || ring.slot === me.slot) return null;
      return { key: hit.key, parentId: ring.parentId, slot: ring.slot };
    };
    const cancelPress = () => { clearTimeout(pressTimer); pressTimer = 0; };
    const onDown = (e: PointerEvent) => {
      if (onDoneBtn(e)) return; // the done button handles its own click
      stopAnim();
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      pointers.set(e.pointerId, local(e));
      if (pointers.size === 1) {
        moved = 0; multi = false; endLift();
        const [px, py] = local(e);
        const hit = hitTest(cellsRef.current, px, py);
        cancelPress();
        if (hit?.goalId) {
          const id = hit.goalId;
          pressTimer = window.setTimeout(() => {
            pressTimer = 0;
            if (moved >= TAP_SLOP || pointers.size !== 1) return;
            clearTimeout(pending);
            last = null;
            const [lx, ly] = pointers.values().next().value ?? [0, 0];
            liftRef.current = { id, ox: lx, oy: ly, x: lx, y: ly, dragging: false, target: null };
            requestRender();
          }, LONG_PRESS_MS);
        }
      } else { multi = true; cancelPress(); endLift(); }
    };
    const onMove = (e: PointerEvent) => {
      const old = pointers.get(e.pointerId);
      const v = cur();
      if (!old || !v) return;
      const nw = local(e);
      const lift = liftRef.current;
      if (lift && pointers.size === 1) {
        lift.x = nw[0]; lift.y = nw[1];
        if (!lift.dragging && Math.hypot(nw[0] - lift.ox, nw[1] - lift.oy) >= TAP_SLOP) lift.dragging = true;
        lift.target = lift.dragging ? dropTarget(lift, nw[0], nw[1])?.key ?? null : null;
        requestRender();
      } else if (pointers.size === 1) {
        moved += Math.abs(nw[0] - old[0]) + Math.abs(nw[1] - old[1]);
        if (moved >= TAP_SLOP) cancelPress();
        setView(panBy(v, nw[0] - old[0], nw[1] - old[1]));
      } else {
        const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)![1];
        setView(pinchView(v, old, other, nw, other));
      }
      pointers.set(e.pointerId, nw);
    };
    const onUp = (e: PointerEvent) => {
      if (onDoneBtn(e)) return;
      const p = pointers.get(e.pointerId) ?? local(e);
      pointers.delete(e.pointerId);
      cancelPress();
      const lift = liftRef.current;
      if (lift) {
        endLift();
        if (e.type === "pointercancel") return;
        if (!lift.dragging) { openDetailsRef.current(lift.id); return; }
        const t = dropTarget(lift, p[0], p[1]);
        if (t) moveToRef.current(lift.id, t.parentId, t.slot);
        return;
      }
      if (pointers.size > 0 || multi) { if (pointers.size === 0) multi = false; return; }
      if (e.type === "pointercancel" || moved >= TAP_SLOP) return;
      const now = performance.now();
      if (last && now - last.t < DOUBLE_TAP_MS && Math.hypot(p[0] - last.x, p[1] - last.y) < DOUBLE_TAP_DIST) {
        clearTimeout(pending);
        last = null;
        animateZoom(p[0], p[1], DOUBLE_TAP_ZOOM);
        return;
      }
      last = { t: now, x: p[0], y: p[1] };
      const hit = hitTest(cellsRef.current, p[0], p[1]);
      clearTimeout(pending);
      if (hit) pending = window.setTimeout(() => { last = null; openEditorRef.current(hit); }, SINGLE_TAP_DELAY);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stopAnim();
      cancelPress();
      const v = cur();
      if (!v || liftRef.current) return;
      const [x, y] = local(e);
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      setView(zoomAt(v, x, y, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015))));
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    const onContext = (e: Event) => e.preventDefault();
    el.addEventListener("contextmenu", onContext);
    return () => {
      el.removeEventListener("contextmenu", onContext);
      cancelPress();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
      clearTimeout(pending);
      stopAnim();
    };
  }, [loaded, setView, requestRender]);

  const convert = useConvert({
    repo, map, goals, onConverted: (u, to) => onConverted?.(u, to), onError: fail,
  });
  const resetView = () => { if (size) setView(fitView(size)); };
  const zoomButton = (k: number) => {
    const v = viewRef.current;
    if (v && size) setView(zoomAt(v, size.w / 2, size.h / 2, k));
  };

  // ---- render ------------------------------------------------------------
  const rootGoal = rootId ? byId.get(rootId) : undefined;
  const lift = liftRef.current;
  const liftGoal = lift ? byId.get(lift.id) : undefined;
  const liftCell = lift ? cells.find((c) => c.goalId === lift.id) : undefined;
  const title = map === null ? "" : map ? map.title : "Map not found";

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
      {error && <div className="banner" role="alert">Could not save: {error}</div>}
      {map === undefined && <section className="empty"><p>This map no longer exists.</p></section>}
      {map && (
        <div className="canvas-wrap">
          <div ref={stageRef} className="stage" aria-label={`${map.title} canvas`} data-testid="stage">
            {cells.map((c) => {
              const g = c.goalId ? byId.get(c.goalId) : undefined;
              const text = g?.text ?? "";
              const gap = Math.min(2, c.size * 0.02);
              const style: React.CSSProperties = {
                left: c.x + gap, top: c.y + gap, width: Math.max(0, c.w - 2 * gap), height: Math.max(0, c.h - 2 * gap),
              };
              const st = c.goalId ? stats.get(c.goalId) : undefined;
              const card = g ? dailyCards.get(g.id) : undefined;
              const isDone = !!g && doneOf(g);
              const overdue = !!g && isOverdue(g.dueDate, isDone, today);
              const status = !g ? "none" : isDone ? "done" : overdue ? "overdue" : st && st.done > 0 ? "progress" : "none";
              const ratio = st ? st.done / st.total : 0;
              const statusStyle = {
                "--ratio": `${Math.round(ratio * 100)}%`,
              } as React.CSSProperties;
              if (c.kind === "block") {
                return (
                  <div
                    key={c.key}
                    className={`block${text || c.center ? " filled" : ""} st-${status}`}
                    style={{ ...style, ...statusStyle, borderRadius: Math.min(3, c.size / 4) }}
                  />
                );
              }
              const isRootCenter = c.goalId === rootId;
              const placeholder = !text && isRootCenter && map.title;
              const hidden = editing?.key === c.key;
              let moveCls = "";
              if (lift && liftGoal) {
                if (c.goalId === lift.id) moveCls = lift.dragging ? " lifted dragging" : " lifted";
                else if (lift.dragging) {
                  const ring = ringOf(c, byId);
                  if (ring && ring.parentId === liftGoal.parentId && ring.slot !== liftGoal.slot) {
                    moveCls = c.key === lift.target ? " drop-ok drop-hover" : " drop-ok";
                  }
                }
              }
              style.borderRadius = Math.min(10, c.size * 0.08);
              style.fontSize = Math.min(34, Math.max(10, c.size * 0.14));
              const pad = Math.min(12, c.size * 0.05);
              style.paddingLeft = pad; style.paddingRight = pad; style.paddingTop = pad; style.paddingBottom = pad;
              style.borderWidth = status === "none" ? 1 : Math.min(4, Math.max(2, c.size * 0.03));
              const btn = Math.min(44, c.size * 0.4);
              const showBtn = c.showText && !hidden && !!g;
              const showDone = showBtn && card?.kind !== "idle" && card?.kind !== "progress";
              const dailyChecked = card?.kind === "check" && card.checked;
              if (showBtn) { style.paddingTop = btn * 0.9; style.paddingBottom = btn * 0.5; }
              return (
                <div
                  key={c.key}
                  className={`cell${moveCls}${c.center ? " center" : ""}${c.goalId ? "" : " empty"}${g?.color ? " has-fill" : ""} st-${status}`}
                  data-key={c.key}
                  style={{ ...style, ...statusStyle, ...(g?.color ? { "--fill": `var(--fill-${g.color})` } : {}) } as React.CSSProperties}
                >
                  {c.showText && !hidden && (
                    <span
                      className={placeholder ? "placeholder" : text ? "label" : "add"}
                      style={text || placeholder ? { WebkitLineClamp: Math.max(1, Math.floor((c.size - (Number(style.paddingTop) || 0) - (Number(style.paddingBottom) || 0)) / (Number(style.fontSize) * 1.15))) } : undefined}
                    >
                      {text || placeholder || (c.size >= 40 ? "+" : "")}
                    </span>
                  )}
                  {showDone && (
                    <button
                      type="button"
                      className={`done-btn${isDone ? " on" : ""}`}
                      data-done-btn=""
                      aria-pressed={isDone}
                      aria-label={card ? (dailyChecked ? `Uncheck "${text || "goal"}" for today` : `Check "${text || "goal"}" for today`) : isDone ? `Mark "${text || "goal"}" not done` : `Mark "${text || "goal"}" done`}
                      style={{ width: btn, height: btn }}
                      onClick={() => (card ? daily.toggleCheck(g!.id, today) : toggle(g!.id))}
                    >
                      <span className="done-box" style={{ width: btn * 0.6, height: btn * 0.6 }}>
                        {isDone && (
                          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                        )}
                      </span>
                    </button>
                  )}
                  {showBtn && (
                    <button
                      type="button"
                      className="details-btn"
                      data-details-btn=""
                      aria-label={`Details for "${text || "goal"}"`}
                      style={{ width: btn * 0.8, height: btn * 0.8, fontSize: btn * 0.6 }}
                      onClick={() => setDetailsId(g!.id)}
                    >
                      ⋯
                    </button>
                  )}
                  {showBtn && overdue && (
                    <span
                      className="overdue-badge"
                      role="status"
                      aria-label="Overdue"
                      title="Overdue"
                      style={{ fontSize: Math.min(16, Math.max(10, c.size * 0.07)) }}
                    >
                      <span aria-hidden="true">⚠</span>{c.size >= 120 && " Overdue"}
                    </span>
                  )}
                  {showBtn && st && (
                    <span className="progress-label" style={{ fontSize: Math.min(20, Math.max(9, c.size * 0.1)) }}>
                      {st.done}/{st.total}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {lift?.dragging && liftCell && liftGoal && (
            <div
              className="cell drag-ghost"
              aria-hidden="true"
              style={{
                left: lift.x - liftCell.size / 2, top: lift.y - liftCell.size / 2, width: liftCell.size, height: liftCell.size,
                fontSize: Math.min(34, Math.max(10, liftCell.size * 0.14)), borderRadius: Math.min(10, liftCell.size * 0.08),
              }}
            >
              <span className="label">{liftGoal.text}</span>
            </div>
          )}
          {menuOpen && (
            <Dialog title="Map menu" onClose={() => setMenuOpen(false)}>
              <div className="stack">
                <p>Free-form removes the limit of 8 children per Goal and shows connector lines.</p>
                <button type="button" className="btn" onClick={() => { setMenuOpen(false); convert.start(); }}>Convert to Free-form</button>
              </div>
              <div className="row"><button type="button" className="btn" onClick={() => setMenuOpen(false)}>Close</button></div>
            </Dialog>
          )}
          {convert.dialogs}
          {detailsId && byId.get(detailsId) && (
            <DetailsSheet
              key={detailsId} goal={byId.get(detailsId)!} onSave={saveDetails} onClose={() => setDetailsId(null)}
              onDelete={byId.get(detailsId)!.parentId !== null ? () => deleteGoal(detailsId) : undefined}
              deleteCount={1 + descendantIds(goals, detailsId).length}
              daily={daily.schedule ? { today, schedule: daily.schedule, onSchedule: daily.saveSchedule } : undefined}
            />
          )}
          {editing && editCell && (
            <CellEditor
              key={editing.key}
              cell={editCell}
              initial={editing.initial}
              placeholder={editing.goalId === rootGoal?.id ? map.title : ""}
              onDraft={(v) => { editDraft.current = v; }}
              onCommit={(v) => commitEdit(editing, v)}
              onCancel={() => setEditing(null)}
            />
          )}
        </div>
      )}
    </main>
  );
}

/** In-place text editor over a cell. `font` overrides the size-derived font size. */
export function CellEditor({ cell, initial, placeholder, font, onDraft, onCommit, onCancel }: {
  cell: Pick<VisibleCell, "x" | "y" | "w" | "h" | "size">; font?: number; initial: string; placeholder: string;
  onDraft: (v: string) => void; onCommit: (v: string) => void; onCancel: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  useEffect(() => { onDraft(initial); ref.current?.focus(); ref.current?.select(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const finish = (save: boolean, value: string) => {
    if (done.current) return;
    done.current = true;
    if (save) onCommit(value); else onCancel();
  };
  const inset = Math.min(2, cell.size * 0.02);
  return (
    <textarea
      ref={ref}
      className="cell-editor"
      aria-label="Goal text"
      defaultValue={initial}
      placeholder={placeholder}
      maxLength={500}
      style={{
        left: cell.x + inset, top: cell.y + inset,
        width: Math.max(0, cell.w - 2 * inset), height: Math.max(0, cell.h - 2 * inset),
        fontSize: font ?? Math.min(34, Math.max(10, cell.size * 0.14)),
        borderRadius: Math.min(10, cell.size * 0.08),
      }}
      onChange={(e) => onDraft(e.target.value)}
      onBlur={(e) => finish(true, e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); finish(true, e.currentTarget.value); }
        else if (e.key === "Escape") { e.preventDefault(); finish(false, ""); }
      }}
    />
  );
}
