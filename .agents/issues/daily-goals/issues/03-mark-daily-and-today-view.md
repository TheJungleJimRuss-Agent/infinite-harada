# 03: Mark a goal Daily and use it from Today

**What to build:** In the details sheet, replace the routines editor with a Daily toggle and weekday picker (default every day; turning off keeps history, turning on resumes it). The Today view lists each top-level Daily goal due today with its Checklist, grouped by Map, with a checked/total count; nested Daily goals appear as read-only derived items that expand to their own Checklist. Children of a Daily goal show a daily check on the map canvas cards (Mandala and Free-form) in place of done, and a Daily goal's card shows today's progress; the routine badge is removed. Ancestors' progress roll-up counts a Daily goal complete only when today's requirement is met and ignores it when nothing is due. Day rolls over at local midnight.

**Blocked by:** 02

**Status:** done

- [x] UI tests: toggle Daily and weekdays, check an item on Today, nested derived item, childless Daily goal as a single checkbox, canvas card check
- [x] Routines UI and its screens are no longer reachable
- [x] Verified in a real browser at phone and desktop widths with no console errors (web-runtime-verification)
