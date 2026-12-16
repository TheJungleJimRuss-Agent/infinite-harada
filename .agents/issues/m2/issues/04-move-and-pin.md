# 04: Move and pin

**What to build:** Long-press then drag moves a Goal and its whole subtree; only the dragged Goal becomes Pinned. A Pinned Goal can be unpinned from its details sheet, and a map-menu Re-layout clears all Pins.

**Blocked by:** 03

**Status:** done

- [x] Long-press lift and drag moves subtree by the same offset; release without moving opens the details sheet; plain drag still pans
- [x] Only the dragged Goal is pinned; descendants follow Layout relative to it
- [x] Unpin in details sheet; Re-layout in map menu
- [x] Subtree-move and pin domain tests; verified in browser (and on touch emulation)
