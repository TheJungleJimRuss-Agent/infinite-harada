# 04: Done and progress

**What to build:** Tapping a leaf toggles done. A parent becomes done automatically when all direct children are done; tapping a parent completes or clears its whole subtree. Parents show progress as done/total (e.g. 3/8) with a pale-to-strong yellow border; 100% is a green border with a check icon; goals with no children show none. Status is never color alone.

**Blocked by:** 03 (Mandala canvas)

**Status:** done

- [x] Roll-up logic unit tested (leaf, parent, subtree toggle, no-children)
- [x] Border colors and 'n/8' label update immediately
- [x] Check icon at 100%
- [x] State persists across reload
