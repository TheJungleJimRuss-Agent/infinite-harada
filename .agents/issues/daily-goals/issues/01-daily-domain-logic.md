# 01: Daily goal domain logic

**What to build:** A pure, fully tested domain module that, given a snapshot of goals, Schedule log, Checks and removed-item records, answers everything the UI needs: whether a Daily goal is due on a date, its Checklist on a date (children existing then, nested Daily goals dropped when not due, the goal itself when childless), whether each item is checked (nested Daily goals derived), whether the day is a Complete day, current and best Streak, completion rate over 7 days / 30 days / all time, heatmap value per date, overall Streak across top-level Daily goals, and a per-item breakdown (including removed items). Also the new types (Schedule change, Daily check, removed-item record). Follows the spec's Implementation Decisions exactly; keep the date helpers from the routines module available.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Tests (TDD) cover: default and weekday schedules, schedule change not rewriting the past, turn off and on, childless Daily goal, child added/deleted mid-history, nested Daily goal due and not due, unfinished today not breaking a Streak, rates, heatmap neutral days, overall Streak, past-day edit eligibility, breakdown with removed items
- [x] No storage or UI imports in the module
- [x] Typecheck and unit tests pass
