# M2 Spec: Free-form mode

Status: ready-for-agent (awaiting explicit "Approved")

Vocabulary follows `GLOSSARY.md` (Map, Goal, Mode, Mandala, Free-form, Slot, Layout, Pin, Re-layout, Collapse, Conversion).

## Problem Statement

A Mandala map caps every Goal at 8 children and forces a rigid 3x3 shape. A person with a messier goal tree (a project with 15 sub-goals, uneven depth) cannot capture it. M1 deferred this: "free-form mode" is the M2 milestone.

## Solution

A Map can be created in Free-form Mode. It is still a tree (one parent per Goal) drawn as a radial mind-map with connector lines, on the same zoomable canvas. There is no child limit. Goals are placed automatically (Layout), can be dragged by hand (Pin), and can be Collapsed. A Map can be converted between Modes. All M1 features (done roll-up, due dates, colors, notes, routines, Today, backup) work on Free-form Maps unchanged.

## User Stories

1. As a person, I want to choose Mandala or Free-form in the New Map dialog (default Mandala), so that I pick the right shape up front.
2. As a person, I want a Free-form Map's root Goal in the center with children fanning outward, so that I see the structure at a glance.
3. As a person, I want connector lines between a Goal and its children, so that the tree is readable.
4. As a person, I want to add any number of children to a Goal, so that I am not limited to 8.
5. As a person, I want to tap a Goal to select it and see a + handle, so that adding a child is one tap.
6. As a person, I want a new child to appear at the next free angle around its parent and open for text entry, so that I can type immediately.
7. As a person, I want Layout to place new Goals without overlapping siblings, so that I never tidy by hand.
8. As a person, I want to long-press a Goal and drag it, so that I can arrange the map my way.
9. As a person, I want dragging a Goal to move its whole subtree by the same offset, so that its branch stays together.
10. As a person, I want only the dragged Goal to become Pinned, so that its descendants still follow Layout relative to it.
11. As a person, I want releasing a long-press without moving to open the details sheet (as in Mandala), so that gestures stay consistent.
12. As a person, I want plain drag to pan, double-tap to zoom, and pinch to zoom (as in Mandala), so that navigation is familiar.
13. As a person, I want a Re-layout action in the map menu that clears all Pins, so that I can recover from a messy arrangement.
14. As a person, I want an Unpin action for a single Goal in its details sheet, so that I can undo one placement.
15. As a person, I want to Collapse a Goal so its descendants hide, so that I can focus on part of a large map.
16. As a person, I want a Collapsed Goal to still show its done/total progress, so that hidden work is not forgotten.
17. As a person, I want Collapse state saved per Goal across sessions, so that the map reopens as I left it.
18. As a person, I want Goal cards sized by depth (see Depth scaling) with long text clipped, so that the map stays tidy; and I want the full text visible when zoomed in or in the details sheet.
19. As a person, I want text and detail to hide when zoomed far out (same semantic zoom as Mandala), so that big maps stay fast.
20. As a person, I want Goals off screen not to be drawn, so that 1,000+ Goals stay smooth.
21. As a person, I want done state, roll-up progress, yellow/green and overdue-red borders, due dates, colors and notes to work on Free-form Goals exactly as in Mandala, so that I do not relearn anything.
22. As a person, I want to attach Routines to Free-form Goals and see them in Today with streaks, so that daily habits work in both Modes.
23. As a person, I want deleting a Goal to delete its descendants (with the existing confirmation), so that no orphans remain.
24. As a person, I cannot reparent Goals; I can only reposition them (as in M1), so that the tree stays simple.
25. As a person, I want to convert a Mandala Map to Free-form at any time, so that I can outgrow the 8-child limit.
26. As a person, I want converted Goals to keep their on-canvas positions as the starting Layout, so that the map does not jump.
27. As a person, I want to convert a Free-form Map to Mandala only when every Goal has 8 or fewer children, so that the result is valid.
28. As a person, I want a refused conversion to list each offending Goal and its child count, and tapping one jumps to it, so that I know what to fix.
29. As a person, I want children assigned to Slots by their angle around the parent (clockwise from the top) when converting to Mandala, so that the result resembles my mind-map.
30. As a person, I want a confirm dialog before any Conversion stating what will be discarded (Slots, or positions/Pins/Collapse), so that I am not surprised.
31. As a person, I want an Undo toast for a short time after Conversion, so that a mistake is recoverable.
32. As a person, I want existing Maps to stay Mandala and open unchanged after the update, so that nothing breaks.
33. As a person, I want old JSON backups to still import, and new backups to include Free-form data, so that my data is safe across versions.
34. As a person, I want the map's Mode shown on Home cards or the map header, so that I know what I am opening.
35. As a person, I want Free-form Maps to work offline and install as a PWA like all other Maps.

## Implementation Decisions

- **Data model (additive).** Goal gains optional `pinned` (bool, default false) and `collapsed` (bool, default false). Existing `x`/`y` hold Free-form positions; in Free-form, `slot` is unused (kept for Mandala data until Conversion discards it). Map `mode` already exists. Dexie schema gets a version bump with an additive upgrade; existing Maps stay Mandala, defaults fill the new fields.
- **Positions.** Free-form Goal `x`/`y` are absolute canvas coordinates of the card center. Layout computes positions for non-pinned Goals; a Pinned Goal keeps its stored position and its descendants are laid out relative to it. Stored `x`/`y` for non-pinned Goals are written after Layout so rendering and culling read one source of truth; Layout reruns when structure changes (add, delete, collapse, Re-layout).
- **Layout module (pure domain).** Radial placement: root at center; each Goal's children occupy an angular sector proportional to their subtree size, at a radius that grows with depth and with child count to avoid overlap; card size per depth (see Depth scaling). Collapsed Goals' descendants are excluded. A new child takes the next free angle in its parent's sector. Deterministic for a given tree.
- **Subtree move (pure domain).** Dragging a Goal translates it and all descendants by the same delta and sets `pinned` on the dragged Goal only. No reparenting is possible.
- **Conversion module (pure domain).** `toFreeForm`: sets Mode, keeps `x`/`y` as the seed positions, discards Slots, sets all `pinned=false`, `collapsed=false`. `toMandala`: validates every Goal has at most 8 children, otherwise returns the list of offenders (id, text, count); on success orders each parent's children by clockwise angle from the top and assigns Slots 0..n-1, recomputes grid `x`/`y` per Mandala rules, discards `pinned`/`collapsed`. Conversion is atomic (single repository write) and returns the prior state so the UI can offer Undo.
- **Tree rules.** `MAX_CHILDREN` and `canAddChild` become Mode-aware: 8 in Mandala, unlimited in Free-form. Move/swap and `validDropSlots` remain Mandala-only. Progress, due, color, routine logic is unchanged.
- **Canvas.** A separate Free-form renderer sits beside the Mandala one, sharing viewport math (pan, zoom, culling), the Pointer Events gesture handler, semantic-zoom thresholds and the details sheet. DOM-based; connectors drawn in one SVG layer, culled with the nodes. Selected node shows a + handle. Collapse toggle shown on Goals that have children.
- **UI.** New Map dialog gains a Mode choice (default Mandala). The map menu gains Convert to Free-form / Mandala and (Free-form only) Re-layout. The details sheet gains Unpin (when pinned) and Collapse. Refusal dialog lists offenders with jump links. Undo toast follows the existing toast pattern.
- **Backup.** Export format version bump; export includes the new fields; import accepts old versions and fills defaults. `createMap` takes a Mode.
- **Depth scaling (reverses fixed-size cards).** In Free-form only, a Goal's card scales by depth: `scale = max(0.25, 0.75^depth)` (root 100%, children 75%, grandchildren 56%, then down to a 25% floor; first set to 0.5 per level and 15%, raised after a phone check). Card size, font, padding, borders, connector stroke (by child depth), + handle, collapse toggle, badges and tap area all derive from the card's own on-screen size. Layout uses per-depth card sizes and ring radii (neighbours keep a gap scaled by the smaller card), so cards never overlap. Culling, fit-to-screen and the semantic-zoom thresholds (block / text) use each card's own on-screen size; a card under 24px on a side keeps a 24px tap area. Mandala is unchanged. Story 18 now reads: cards are sized by depth, long text is clipped.
- **No ADR.** The decisions are reversible or follow from the data model; none meets the ADR bar.

## Testing Decisions

- Good tests assert external behavior: given a tree, what positions/Slots/errors come out; given a gesture or tap, what the screen and stored data show. They do not assert internal helper structure.
- **Seams (proposed, highest available):**
  1. Pure domain functions (Layout, subtree move, Conversion, Mode-aware tree rules): the main seam; Vitest, no DOM.
  2. Repository/backup level: Dexie migration (v1 data upgrades with defaults), Conversion write atomicity, export/import round trip including old-format import. Uses the existing fake-indexeddb setup.
  3. UI component tests for the New Map dialog Mode choice, the map-menu Conversion flow (confirm, refusal list, Undo) and details-sheet Unpin/Collapse, via Testing Library.
  Canvas gestures and rendering are verified manually in the browser and on a device (as in M1 tickets 03 and 09), not by unit tests.
- Prior art: `tree.test.ts`, `move.test.ts`, `progress.test.ts` (domain), `dexieRepository.test.ts` and `backup.test.ts` (data), `HomeScreen.test.tsx`, `DetailsSheet.test.tsx`, `SettingsScreen.test.tsx` (UI).
- Layout properties to test: root centered; no two non-pinned cards overlap for trees up to 200 Goals with uneven fan-out; deterministic; pinned Goals unchanged; collapsed descendants excluded; 1,000-Goal Layout finishes quickly.
- Conversion properties: Free-form to Mandala to Free-form keeps text, done, parentage; Slots follow clockwise angle; offender list is exact.

## Out of Scope

Cross-links or multiple parents; reparenting; undo/redo beyond the Conversion Undo toast; keeping both Modes' data across Conversion; auto-growing cards (depth scaling is fixed by rule); search; images; sync (M3); Capacitor wrap (M4); a Free-form template library; keyboard shortcuts beyond what exists.

## Further Notes

- Real-phone smoothness at 1,000 and 10,000 Goals was only measured on the desktop proxy in M1; Free-form adds connector drawing, so re-check performance on a device before calling M2 done.
- Update `docs/SPEC.md` Milestones and `.agents/PROJECT_NOTES.md` when M2 completes.
