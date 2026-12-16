# Daily goals Spec: daily routines, history and Statistics

Status: ready-for-agent (awaiting explicit "Approved")

Vocabulary follows `GLOSSARY.md` (Daily goal, Checklist, Check, Schedule, Complete day, Streak, Statistics, plus Map, Goal, Mode).

## Problem Statement

Routines are a separate list of text items hanging off a Goal. They are not part of the goal tree, so a person cannot say "this whole branch is something I do every day". Routines also give no real picture over time: only a streak per routine, with no completion rates, no calendar and no way to fix a forgotten tick.

## Solution

A Goal can be marked a Daily goal. Its direct children become a Checklist that must be fully checked on every day of its Schedule (every day by default, or chosen weekdays). The Today view lists each Daily goal due today with its Checklist, grouped by Map. Checks are stored per date, so history builds up. A new Statistics page shows overall and per-goal Streaks, completion rates, a calendar heatmap and a per-item breakdown, and lets the person fix any past due day from the calendar. Routines are removed.

## User Stories

1. As a person, I want to mark any Goal as a Daily goal from its details sheet, so that its children become a daily checklist.
2. As a person, I want a Daily goal to default to every day, so that "daily" works with no setup.
3. As a person, I want to optionally pick weekdays for a Daily goal, so that a Mon/Wed/Fri habit is not marked missed on Tuesday.
4. As a person, I want to turn Daily off again, so that a goal can go back to being ordinary.
5. As a person, I want turning Daily back on to continue the same history, so that a mis-tap does not lose my streak.
6. As a person, I want the time Daily was off not to count as missed days, so that a pause is not punished.
7. As a person, I want the children of a Daily goal to show a per-day check instead of a permanent done state, so that they reset each day.
8. As a person, I want checklist items to reset at local midnight, so that each day starts fresh.
9. As a person, I want a Daily goal with no children to be a single checkbox itself, so that a simple habit needs no child.
10. As a person, I want the Today view to list every Daily goal due today with its Checklist, grouped by Map, so that I see my day in one place.
11. As a person, I want to check items off on the Today view with one tap, so that daily use is fast.
12. As a person, I want the Today view to show how many items are checked out of the total, so that I see how much is left.
13. As a person, I want Daily goals not due today to be absent from Today, so that the list is only what I owe.
14. As a person, I want to check an item directly on the Map canvas card too, so that I do not need to leave the map.
15. As a person, I want a Daily goal's card to show today's progress (checked of total), so that the map reflects my day.
16. As a person, I want a Daily goal to be allowed inside another Daily goal, so that I can structure a routine in groups.
17. As a person, I want a nested Daily goal to count as checked only when its own Checklist is complete, so that I never tick it by hand.
18. As a person, I want a nested Daily goal to drop out of the outer Checklist on days it is not due, so that its Schedule is respected.
19. As a person, I want a child added today to count only from today, so that past days are not retroactively failed.
20. As a person, I want a deleted child's past checks to stay in my history, so that stats stay honest.
21. As a person, I want a deleted child to stop being required from the day it is removed, so that the checklist stays current.
22. As a person, I want renaming a goal to rename it in history too, so that the breakdown reads sensibly.
23. As a person, I want changing a Schedule not to rewrite past results, so that my streak is trustworthy.
24. As a person, I want deleting a Daily goal to delete its history, so that nothing stale lingers.
25. As a person, I want old Routines discarded, so that there is one way of doing daily things.
26. As a person, I want my old backups to still import, so that I do not lose data from before this change.
27. As a person, I want exports to include Daily goal history, so that backups cover it.
28. As a person, I want a Statistics page reachable from the header next to Today and Settings, so that I can find it.
29. As a person, I want the Statistics overview to show my overall current and best Streak, so that I see consistency at a glance.
30. As a person, I want the overall Streak to need every Daily goal due that day to be complete, so that "a good day" means all of it.
31. As a person, I want completion rates for the last 7 days, 30 days and all time, so that I see trends.
32. As a person, I want a year heatmap across all Daily goals shaded by the share of required items checked, so that patterns stand out.
33. As a person, I want days when nothing was due to show as neutral in the heatmap, so that they are not read as failures.
34. As a person, I want a list of my Daily goals on Statistics with each one's current Streak and rate, so that I can compare them.
35. As a person, I want to tap a Daily goal to see its own Streak, best Streak, rates and month calendar, so that I can study one habit.
36. As a person, I want a per-item breakdown in that detail showing how often each item was missed, so that I see what to fix.
37. As a person, I want removed items to appear in the breakdown labelled as removed, so that history still adds up.
38. As a person, I want to tap a past day in the month calendar and check or uncheck its items, so that I can fix a forgotten tick.
39. As a person, I want to be unable to edit days the goal was not due, or future days, so that the data stays meaningful.
40. As a person, I want an unfinished today not to break my Streak, so that I am not penalised before the day ends.
41. As a person, I want checking and unchecking to update stats immediately, so that the page is never stale.
42. As a person, I want everything to work offline and on both Mandala and Free-form Maps, so that behaviour is consistent.
43. As a person, I want a Daily goal with children that are all not due to be skipped that day, so that it is not marked missed.

## Implementation Decisions

- **Domain module (new, pure):** answers, for a snapshot of goals, Schedule log, Checks and removed-item records: the Checklist of a Daily goal on a date, whether it is due, whether each item is checked, whether the day is a Complete day, Streak (current and best), completion rate over a window, heatmap values and per-item breakdown. No storage or UI knowledge. Replaces the routines domain module, whose date helpers (local date keys, weekday, add days, midnight timer) are kept.
- **Schedule log:** per Daily goal, a dated list of changes `{from date, weekdays or off}`. The Schedule in effect on a date is the latest entry on or before it. "Off" marks Daily as not tracked from that date. Several changes on one date keep only the last. A goal is Daily now when its latest entry is not "off".
- **Checks:** one record per `{item goal id, date}`. The item is a child of a Daily goal, or the Daily goal itself when it has no children. A nested Daily goal has no Checks of its own as a child item; its state is derived. A Check on a date the item was not due is never created.
- **Checklist composition on a date:** the Daily goal's direct children that existed that date, minus nested Daily goals not due that date. A child exists from the date it was created through the day before it was removed. If the goal has no children that date, the goal itself is the single item. If it has children but none are required that date, the goal has no requirement that day: it is neither complete nor missed, and does not count toward Streaks or rates.
- **Removed-item records:** when a Goal that is (or was) an item of a Daily goal is deleted, a record keeps its id, parent, text, created date and removed date. They are what the breakdown and past days need. Deleting a Daily goal deletes its Schedule log, Checks and these records, including those of its nested goals.
- **Re-parenting:** if a Goal moves to a different parent, treat it as removal from the old Checklist and addition to the new one on the move date. The ticket must check how the existing move feature behaves.
- **Streak and rates:** only dates that have a requirement count. An unfinished today does not break a Streak, and today counts in a rate only once complete. Overall Streak: consecutive dates on which every top-level Daily goal due that day was complete; dates with none due are skipped. Nested Daily goals are part of their outer goal and do not count separately at top level.
- **Heatmap value per date:** checked required items divided by required items across top-level Daily goals; no requirement is a neutral state.
- **Past-day edits:** allowed for any date up to today on which the item was required, from the Statistics month calendar only. Never future dates.
- **Done state of checklist children:** replaced by the daily Check in the UI. Their stored done flag is left untouched and ignored. Ancestors' progress roll-up counts a Daily goal as complete only when today's requirement is met and ignores it when nothing is due (assumption: not covered in the grilling, confirm in review).
- **Persistence:** the repository interface drops the routine and routine-check operations and gains operations for the Schedule log, Checks and removed-item records. The database upgrade drops the old routine tables with no migration. Export format is versioned: new exports carry the Daily data; imports of older backups succeed and ignore routine data.
- **UI:** Today view reworked to show Daily goals with their Checklists (nested Daily goals shown as read-only derived items that expand to their own Checklist). The details sheet gains a Daily toggle and weekday picker in place of the routines editor. Canvas cards show today's check for items and progress for Daily goals; the routine badge goes. A Statistics route is added to the hash router and linked from the header. Statistics has an overview (overall Streaks, 7/30-day and all-time rates, year heatmap, list of Daily goals) and a per-goal detail (Streaks, rates, month calendar with edits, per-item breakdown).
- Nothing leaves the device; no accounts or sync in this feature.

## Testing Decisions

- **What makes a good test:** assert external behaviour (what a person would see: the Checklist for a date, whether a day is complete, the Streak number, what survives a delete or import), not internal structure. Build scenarios from plain data and dates, not from the clock.
- **Seam 1, highest: the domain module.** Feed snapshots of goals, Schedule log, Checks and removed records; assert Checklists, Complete days, Streaks, rates, heatmap values and breakdowns. Cases: default schedule, weekday schedule, schedule change, turning off and on, childless Daily goal, child added or deleted mid-history, nested Daily goal due and not due, unfinished today, past-day edit eligibility, overall Streak.
- **Seam 2: the repository** (the existing Dexie tests with a fake IndexedDB): the upgrade drops routines, deleting a Daily goal removes its history and records, deleting a child leaves a removed record, export and import round trip, and import of an old backup with routines.
- **Thin UI tests:** Today toggling a Check, the details sheet Daily toggle, Statistics rendering from seeded data and a past-day edit.
- **Prior art:** `routines.test.ts` (streak logic, pure), `dexieRepository.test.ts`, `backup.test.ts`, `Routines.test.tsx`, `HomeScreen.test.tsx`.

## Out of Scope

- Reminders and notifications.
- Targets other than every checklist item (for example "3 of 5 is enough").
- Cross-device sync of history (M3).
- Editing a past day outside the Statistics calendar.
- Per-item weekday schedules for ordinary children (only Daily goals have a Schedule).
- Migrating old Routines or their history.
- Goals deeper than direct children becoming a checklist.

## Further Notes

- New glossary terms are already in `GLOSSARY.md`; "Routine" is retired.
- `docs/SPEC.md` still describes Routines and must be updated when this lands.
- The history model (per-date Checks plus a dated Schedule log, rather than daily snapshots) is the hardest decision to reverse; worth an ADR if the user wants one.
