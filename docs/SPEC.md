# InfiniteHarada: Spec (APPROVED 2026-12-15)

Wayfinding record: [wayfinder/map.md](wayfinder/map.md). M1 decisions below are settled there; sections marked *open* are not.

## Purpose
A tool for the Harada method where every goal breaks into smaller goals, all visually connected on one zoomable canvas.

## Decisions
| Topic | Decision |
|---|---|
| Platform | Web app, touch-first. Installable PWA for Android first, then iOS. Capacitor wrap later. |
| Modes | Per map: **Mandala** (strict 3x3) or **Free-form** (node graph). M1 ships Mandala only. |
| Visual | Zoomable/pannable canvas. Each cell nests its own 3x3 sub-grid inside itself (fractal mandala), to unlimited depth. No connector lines in M1 (nesting replaces them). |
| Storage | Local-first (IndexedDB via Dexie). Supabase sync and accounts in M3. |
| M1 scope | Mandala canvas, goal functions below, routines, local save, data safety, installable PWA. No accounts. |

## Data model
- `Map { id, title, mode: "mandala" | "freeform", rootGoalId, createdAt, updatedAt }`
- `Goal { id, mapId, parentId | null, text, slot (0-7, mandala only), x, y (free-form only), done, notes, dueDate?, color?, createdAt, updatedAt }`
- `Routine { id, goalId, text, weekdays (subset of 0-6; all = daily), createdAt, updatedAt }`
- `RoutineCheck { routineId, date (local YYYY-MM-DD) }`, one row per check-off.
- Tree shape (one parent per goal). A goal has up to 8 children; it is the center of its own 3x3 grid. Stable IDs and timestamps on every record so Supabase sync maps 1:1 later.

## Goal functions (M1)
- **Done and progress:** leaves are checked by hand. A parent turns done automatically when all its direct children are done. Tapping a parent completes (or clears) its whole subtree. Progress = done direct children / direct children, shown pale to strong yellow and as "3/8"; 100% is green with a check icon. A goal with no children shows no progress.
- **Details sheet:** opened by long-press or a details button. Plain-text notes, date-only due date (no time, no reminders; overdue is red; parents inherit nothing), and a fill color.
- **Colors:** status is the cell **border** (yellow progress, green done, red overdue). The user-picked color is the cell **fill**. Palette about 8 pale fills with readable text contrast; status is never color alone ("3/8" and a check icon too).
- **Moving:** swap two cells in one grid, or move a goal into an empty slot in the same grid; subtrees travel with the goal. Long-press lifts a cell, then drag; plain drag pans. Visible targets only. Moving to a different parent is out of M1.
- **Routines:** a recurring item attached to any goal, separate from the 8 action cells. Daily or chosen weekdays; day rolls over at local midnight. A Today view lists routines across all goals with check-off, a streak per routine, and a small badge on the goal's cell. Routines never affect progress or done state.

## Canvas interaction (mobile first, prototyped in [wayfinder/prototype/zoom.html](wayfinder/prototype/zoom.html))
- Pinch zoom, drag pan, tap toggles done on a cell, double-tap zooms 3x at that point, long-press opens actions and move. Wheel zoom on desktop.
- Semantic zoom: cells under about 14 px collapse to solid status blocks, text appears above about 26 px, sub-grids render only when their cell is large enough.
- Rendering: HTML cells laid out in screen pixels each frame (crisp text at any zoom), off-screen cells culled, so live DOM stays bounded (about 40 to 335 elements on desktop, about 1 ms per render). Own Pointer Events handler, `touch-action: none`. Fallback if a mid-range Android misses 60 fps: Canvas 2D plus a DOM overlay.

## Data safety and PWA (M1)
- Whole-database JSON export and import in Settings (includes routines and checks).
- Request `navigator.storage.persist()` at the first real save; show its state in Settings; a denial is not an error.
- Install-to-Home-Screen nudge, strongest on iOS (Safari tabs lose data after 7 idle days).
- A visible banner on any failed write (quota or otherwise); never a silent loss. Show `storage.estimate()` in Settings.
- `vite-plugin-pwa` with `generateSW` and `registerType: 'prompt'` (not autoUpdate): "update available" and "offline ready" toasts, `cleanupOutdatedCaches` on, flush writes before updating. Dexie migrations from v1.

## Tech (proposed)
Vite + TypeScript + React, Dexie behind a `Repository` interface (Supabase swappable), `vite-plugin-pwa`, Vitest for tree, slot, roll-up and routine-streak logic (TDD).

## Milestones
1. **M1:** everything above plus map list and create/rename/delete (chrome *open*).
2. **M2:** free-form mode.
3. **M3:** Supabase accounts and sync (last-write-wins per goal).
4. **M4:** Capacitor wrap, Android then iOS.

## Out of scope for M1
Accounts, sync, sharing, free-form mode, search, undo/redo, image/PDF export, templates, guided creation, reminders and notifications, connector lines, re-parenting goals, custom routine schedules.

## Decided: chrome and identity
- **Navigation:** app opens to a home screen of map cards with a + button. Tap opens the canvas; back returns home. Long-press a card for rename/delete (delete confirms). Settings (export/import, theme) behind a gear on home. Empty state: single prompt to create the first map.
- **Visual identity:** "calm paper": warm off-white canvas, ink-dark text, one muted accent, humanist/serif type. Dark mode follows the system. Exact palette values and fonts set during implementation, within status-color constraints.
- **Name:** keep working title "InfiniteHarada"; revisit before public release.

## Open
- Measure frame rate at 1,000 and 10,000 real goals on mid-range Android, and iOS touch behavior.
- Whether Safari-tab data carries into the installed iOS app (test on a real device).
- Cross-links between goals: assumed no (tree only).
