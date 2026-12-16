# 02: Daily goal persistence, upgrade and backup

**What to build:** Store Schedule log, Checks and removed-item records through the Repository (Dexie), replacing the routine and routine-check operations. The database upgrade drops the old routine tables without migrating. Deleting a Goal records a removed-item record when it was an item of a Daily goal; deleting a Daily goal erases its Schedule log, Checks and records (including nested goals'). Export carries the new data in a versioned format; importing an older backup (with routines) succeeds and ignores routine data. Moving a Goal to a new parent is treated as removal plus addition on the move date.

**Blocked by:** 01

**Status:** done

- [x] Repository tests (fake IndexedDB): upgrade drops routines, delete child leaves a removed record, delete Daily goal erases its history, export/import round trip, old backup imports
- [x] The reporting/wrapper repository is updated to match
- [x] Typecheck and tests pass; app still builds (routine UI may be temporarily stubbed out only if ticket 03 replaces it)
