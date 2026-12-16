# 06: Convert modes

**What to build:** The map menu converts a Map between Mandala and Free-form. Free-form to Mandala is allowed only when every Goal has 8 or fewer children, assigning Slots by clockwise angle from the top; otherwise a list of offending Goals (with counts and jump links) is shown. A confirm dialog states what is discarded, and an Undo toast follows.

**Blocked by:** 03

**Status:** done

- [x] Mandala to Free-form keeps positions as the seed Layout, discards Slots
- [x] Free-form to Mandala validates, orders children by angle, assigns Slots, discards pins/collapse
- [x] Refusal dialog lists offenders; tapping one jumps to it
- [x] Confirm dialog before converting; Undo toast restores the prior state atomically
- [x] Conversion domain, repository and dialog tests pass; round trip keeps text, done and parentage

## Decisions (implemented)

- **Seeding without a jump.** Mandala never stores x/y (always 0) and Free-form Layout is computed in memory and ignores stored x/y for non-pinned Goals, so there are no positions to carry. What keeps the map from jumping is sibling order: `toFreeForm` renumbers each parent's children 0..n-1 in clockwise-from-top ring order (Mandala slots 1,2,4,7,6,5,3,0), which is the order Layout fans them out, so every child lands in the direction it had in the grid. Stored x/y are kept, pinned/collapsed set false. The Free-form screen opens with its own fit-to-bounds view. Tested in `src/domain/convert.test.ts` (Layout angles match ring directions) and checked in the browser.
- **Slots after Free-form to Mandala** are 0..n-1 by angle (per spec), so ring cells can be rearranged compared with the grid before a round trip. Text, done and parentage are kept.
- Conversion writes through `Repository.saveMapWithGoals` (one Dexie transaction), only the changed goals; Undo writes the prior map and goals through the same method. `MapScreen` owns the Undo toast (8 s) so it survives the screen swap.
