# 01: Date schedule on a Daily goal

**What to build:** A Daily goal's Schedule can be either repeating weekdays or one or more specific dates (never both). In a Goal's Details sheet the person switches kind and picks dates with a mini month picker. A Date-scheduled Goal shows on the Today screen on its dates with its Checklist, supports per-date Checks (late Checks allowed, future refused), and a missed date stays missed. Backups carry the new Schedule shape; older backups still import. Kind changes are dated, so past days keep their old Schedule.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Schedule entries can hold weekdays or a set of dates; existing weekday data keeps working
- [ ] Details sheet: switch kind, multi-select dates, add and remove dates
- [ ] Goal is due only on its dates; children form the Checklist; no children means one tick
- [ ] Appears on Today on a scheduled date; missed dates stay missed; late Check works, future does not
- [ ] Roll-up counts it only on a day it is due and met
- [ ] Backup export/import round-trips Date schedules; old-version backups import
- [ ] Tests at the domain seam (daily.test.ts style) and backup.test.ts
