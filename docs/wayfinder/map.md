---
label: wayfinder:map
tracker: local-markdown (tickets in ./tickets, one file each; research notes in ./research)
---

# Map: InfiniteHarada, way to a build-ready M1 spec

## Destination

A build-ready spec for **M1** (nested 3x3 Mandala canvas, goal functions, local save, installable PWA) with every open decision settled, so [docs/SPEC.md](../SPEC.md) can go straight to tickets and implementation. Free-form mode, Supabase sync and Capacitor are out of this map.

## Notes

- Domain: the Harada method. Central goal, 8 sub-goals, 8 actions each; here any cell can become its own grid, to unlimited depth.
- Draft spec: [docs/SPEC.md](../SPEC.md). Tickets resolve decisions that get folded back into it.
- Platform: touch-first PWA, Android first. Stack proposal: Vite + React + TS, Dexie, vite-plugin-pwa.
- Claim a ticket by setting `assignee:` in its front matter. Blocking is the `blocked-by:` line; a ticket is on the frontier when open, unassigned and every blocker is closed.
- No git repo, so research findings go to `research/<name>.md`, not a throwaway branch.

## Frontier (open, unblocked, unclaimed)

(none; all tickets closed)

## Blocked



## Decisions so far

- [Done and progress colors](tickets/01-done-and-progress-colors.md): leaves checked by hand; parents auto-green when all direct children are done; tapping a parent completes (or clears) the whole subtree; progress = done direct children / direct children, pale to strong yellow, green at 100%.
- [Rendering approach](tickets/06-research-canvas-rendering.md): DOM cells + one SVG connector layer in a transformed wrapper, own pointer handler, cull off-screen grids; Canvas 2D is the fallback. Needs measuring in the prototype. (research, not yet user-reviewed)
- [PWA offline and storage](tickets/07-research-pwa-offline-storage.md): vite-plugin-pwa `generateSW` with prompt updates; IndexedDB can be evicted, so local data needs safeguards; iOS install is manual. (research, not yet user-reviewed)

- [Goal details and color conflicts](tickets/02-goal-details-and-color-conflicts.md): plain-text notes in a bottom sheet; date-only due dates, overdue red; status is the border (yellow/green/red), user color is the fill.
- [Data safety](tickets/08-data-safety-export-and-persistence.md): JSON export/import, persist() at first save, install nudge, failed-write banner, all in M1.
- [Daily routines](tickets/04-daily-routine-checklists.md): recurring items on a goal, daily or chosen weekdays, Today view + streaks, no effect on roll-up.
- [Canvas zoom feel](tickets/05-canvas-zoom-prototype.md): nested-in-cell layout works on a phone; no connectors; tap toggles done, double-tap zooms.
- [Moving goals](tickets/03-moving-and-reordering-goals.md): swap and move-to-empty within one grid via long-press drag; re-parenting out of M1.

## Not yet specified

- Navigation chrome: map list, create/rename/delete map, settings, empty and first-run states.
- Visual identity: palette beyond status colors, accessibility of color (also show "3/8" and a check icon), typography, name and branding.
- Performance limits for very deep or large maps, once the prototype has measured them.
- Final data model, once the function tickets close.
- Cross-links between goals (a graph rather than a tree); assumed no.

## Out of scope

- Free-form node-graph mode, Supabase accounts and sync, Capacitor wrap (later milestones in the spec).
- Search, undo/redo, image/PDF export (not chosen for M1).
- Templates/examples and guided creation wizard (not chosen for M1).
