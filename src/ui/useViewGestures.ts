import { useEffect, useRef, type RefObject } from "react";
import { panBy, pinchView, zoomAt, type ScaleLimits, type View } from "./viewMath";

const TAP_SLOP = 8;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_DIST = 30;
const DOUBLE_TAP_ZOOM = 3;
const ZOOM_ANIM_MS = 180;
const SINGLE_TAP_DELAY = DOUBLE_TAP_MS - 20;
const LONG_PRESS_MS = 500;

/** Optional long-press lift: hold on an item, then drag it. Offsets are screen px from where the press began. */
export interface LiftHandlers {
  /** Id of the item under (x, y), or null. */
  hit: (x: number, y: number) => string | null;
  start: (id: string) => void;
  move: (id: string, dx: number, dy: number) => void;
  /** Finger up: `dragged` is false for a hold released without moving. */
  end: (id: string, dx: number, dy: number, dragged: boolean) => void;
  cancel: (id: string) => void;
}

/**
 * Pointer Events pan, pinch, double-tap zoom and wheel zoom on `el`, as on the Mandala canvas.
 * Reads the current view via getView and reports changes through setView.
 * `onTap` gets a single tap (x, y in element px) once it can no longer be the first half of a double-tap.
 */
export function useViewGestures(
  elRef: RefObject<HTMLElement | null>, enabled: boolean,
  getView: () => View | null, setView: (v: View) => void, getLimits: () => ScaleLimits,
  onTap?: (x: number, y: number) => void, lift?: LiftHandlers,
) {
  const api = useRef({ getView, setView, getLimits, onTap, lift });
  api.current = { getView, setView, getLimits, onTap, lift };

  useEffect(() => {
    const el = elRef.current;
    if (!el || !enabled) return;
    const pointers = new globalThis.Map<number, [number, number]>();
    let moved = 0, multi = false, anim = 0, pending = 0, pressTimer = 0;
    let lifted: { id: string; ox: number; oy: number; dragging: boolean } | null = null;
    const cancelPress = () => { clearTimeout(pressTimer); pressTimer = 0; };
    let last: { t: number; x: number; y: number } | null = null;
    const local = (e: { clientX: number; clientY: number }): [number, number] => {
      const r = el.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const stopAnim = () => { cancelAnimationFrame(anim); anim = 0; };
    const animateZoom = (px: number, py: number, k: number) => {
      const from = api.current.getView();
      if (!from) return;
      const t0 = performance.now();
      stopAnim();
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / ZOOM_ANIM_MS);
        const e = 1 - (1 - t) * (1 - t);
        api.current.setView(zoomAt(from, px, py, k ** e, api.current.getLimits()));
        anim = t < 1 ? requestAnimationFrame(step) : 0;
      };
      anim = requestAnimationFrame(step);
    };
    const onDown = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest("button")) return;
      stopAnim();
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      pointers.set(e.pointerId, local(e));
      if (pointers.size === 1) {
        moved = 0; multi = false;
        cancelPress();
        const [px, py] = local(e);
        const id = api.current.lift?.hit(px, py) ?? null;
        if (id) {
          pressTimer = window.setTimeout(() => {
            pressTimer = 0;
            if (moved >= TAP_SLOP || pointers.size !== 1) return;
            clearTimeout(pending);
            last = null;
            lifted = { id, ox: px, oy: py, dragging: false };
            api.current.lift?.start(id);
          }, LONG_PRESS_MS);
        }
      } else {
        multi = true; cancelPress();
        if (lifted) { api.current.lift?.cancel(lifted.id); lifted = null; }
      }
    };
    const onMove = (e: PointerEvent) => {
      const old = pointers.get(e.pointerId);
      const v = api.current.getView();
      if (!old || !v) return;
      const nw = local(e);
      if (lifted && pointers.size === 1) {
        const dx = nw[0] - lifted.ox, dy = nw[1] - lifted.oy;
        if (!lifted.dragging && Math.hypot(dx, dy) >= TAP_SLOP) lifted.dragging = true;
        if (lifted.dragging) api.current.lift?.move(lifted.id, dx, dy);
      } else if (pointers.size === 1) {
        moved += Math.abs(nw[0] - old[0]) + Math.abs(nw[1] - old[1]);
        if (moved >= TAP_SLOP) cancelPress();
        api.current.setView(panBy(v, nw[0] - old[0], nw[1] - old[1]));
      } else {
        const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)![1];
        api.current.setView(pinchView(v, old, other, nw, other, api.current.getLimits()));
      }
      pointers.set(e.pointerId, nw);
    };
    const onUp = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId) && e.target instanceof Element && e.target.closest("button")) return; // a button's own press
      const p = pointers.get(e.pointerId) ?? local(e);
      pointers.delete(e.pointerId);
      cancelPress();
      if (lifted) {
        const l = lifted;
        lifted = null;
        if (e.type === "pointercancel") api.current.lift?.cancel(l.id);
        else api.current.lift?.end(l.id, p[0] - l.ox, p[1] - l.oy, l.dragging);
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
      clearTimeout(pending);
      pending = window.setTimeout(() => { last = null; api.current.onTap?.(p[0], p[1]); }, SINGLE_TAP_DELAY);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stopAnim();
      cancelPress();
      const v = api.current.getView();
      if (!v || lifted) return;
      const [x, y] = local(e);
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      api.current.setView(zoomAt(v, x, y, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015)), api.current.getLimits()));
    };
    const onContext = (e: Event) => e.preventDefault();
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("contextmenu", onContext);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("contextmenu", onContext);
      clearTimeout(pending);
      cancelPress();
      stopAnim();
    };
  }, [elRef, enabled]);
}
