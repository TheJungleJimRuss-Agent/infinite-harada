Status: ready-for-agent

# Calendar and date-scheduled Daily goals

## Problem Statement

A person can set a due date on a Goal and mark a Goal as a Daily goal, but there is no place to see what is coming up across their Maps, and no way to say "do this Goal on this one day". They cannot plan a specific day, and due dates are only visible by opening each Map.

## Solution

Add a **Calendar** page: a month grid across all Maps showing Goals that are due or scheduled on each day. Opening a day lists those Goals, lets the person complete them, and lets them add a new Goal scheduled for that day. A Daily goal's **Schedule** gains a second kind, a **Date schedule** (one or more specific dates), alongside the existing repeating weekdays. A Goal uses one or the other, never both. A Date-scheduled Goal works like any Daily goal on those days: per-date Checks, children as the Checklist, late Checks allowed. It has no Streak. Due dates stay separate and keep the Goal's normal done state.

## User Stories

1. As a person with several Maps, I want one Calendar across all my Maps, so that I see everything coming up in one place.
2. As a person, I want a month grid with markers on days that have Goals, so that I can see busy and free days at a glance.
3. As a person, I want to move to the previous and next month and jump back to today, so that I can plan ahead and look back.
4. As a person, I want today highlighted on the grid, so that I can orient myself.
5. As a person, I want to tap a day and see its Goals, so that I know what to do that day.
6. As a person, I want each entry labelled with its Map, so that I know where it belongs.
7. As a person, I want Goals with a due date shown on their due day, so that deadlines are visible.
8. As a person, I want to tick a due-date Goal from the day view, so that I can finish it without opening its Map.
9. As a person, I want overdue due-date Goals shown clearly as overdue, so that I notice missed deadlines.
10. As a person, I want to set a Goal to be done on one or more specific dates, so that I can plan a one-off day.
11. As a person, I want to pick those dates with a mini month picker in the Goal's Details, so that setting them is quick.
12. As a person, I want to add and remove individual dates later, so that plans can change.
13. As a person, I want a Goal to have either weekdays or specific dates, not both, so that its meaning stays clear; switching kinds is explicit.
14. As a person, I want a date-scheduled Goal to appear on its dates in the Calendar, so that I can complete it there.
15. As a person, I want each date-scheduled Goal to have its own Check per date, so that finishing it on one date does not finish the others.
16. As a person, I want a date-scheduled Goal with child Goals to ask for each child that day, and be complete when all are checked, so that sub-steps work like they do in Daily goals.
17. As a person, I want a date-scheduled Goal with no children to be done with one tick, so that simple things stay simple.
18. As a person, I want a missed date to stay missed and not move to today, so that history is honest.
19. As a person, I want to still check a past scheduled date late, so that I can correct my record, but never a future date.
20. As a person, I want past, complete, missed and pending days distinguishable in the day view and on the grid, so that I see how I did.
21. As a person, I want to add a new Goal scheduled for a chosen day from the Calendar, choosing its Map and parent, so that planning happens where I am looking.
22. As a person, I want a date-scheduled Goal due today to appear on the Today screen, so that today's work is in one place.
23. As a person, I want a date-scheduled Goal to count toward its ancestors' progress only on a day it is due and met, matching other Daily goals, so that roll-ups stay consistent.
24. As a person, I want date-scheduled Goals in Statistics with completion rate and per-day history but no Streak, so that numbers are meaningful.
25. As a person, I want weekday-repeating Daily goals kept off the Calendar, so that it is not flooded with every-day entries.
26. As a person, I want deleting a Goal to keep past history intact, as with other Daily goals.
27. As a person, I want my date schedules included in backup export and import, so that nothing is lost.
28. As a person, I want old backups to still import, so that I am not locked out of my data.
29. As a person, I want the Calendar to work offline and on a phone-sized screen with touch-sized targets, so that it fits the PWA.
30. As a person, I want the page to update at midnight so "today" stays right.

## Implementation Decisions

- **Schedule model**: the Schedule log entry (dated, latest on or before a date applies, null = off) generalises so an entry holds either weekdays or a set of dates. Dates are local YYYY-MM-DD. An entry with dates means "due on exactly these dates". Changing kind is a new dated entry, so past days keep being judged by the Schedule in effect then.
- **Due-ness**: the existing "is this Goal due on date X" function handles both kinds; everything downstream (Checklist, day progress, day status, completion rate, roll-up, late-Check rules) keeps working unchanged for Date schedules.
- **Streaks**: Streak functions return nothing/hidden for Goals whose current Schedule is a Date schedule; the Statistics page hides the Streak for them and shows rate and history. Heatmap includes them like other Daily goals.
- **Calendar read model**: a pure module builds, from the Maps, Goals and Daily snapshot, per-date entries of two kinds: due-date Goals (done state, overdue flag) and Date-scheduled Goals (day status, Checklist progress). It also provides per-day marker summaries for the month grid. Reuses the existing month grid helper and date helpers.
- **Entries**: a Date-scheduled Goal is a top-level entry when it is not nested inside another Daily goal (same rule as Today); nested ones show under their parent's Checklist. Due-date entries are Goals not covered by a Daily goal's Checklist behaviour.
- **Calendar page**: new top-level route and navigation entry beside Today and Statistics. Month grid, month navigation, today button, day panel with entries, tick controls, and an "Add goal" action.
- **Add from a day**: asks for Map and parent (default root Goal of the chosen Map), creates the Goal and gives it a Date schedule of that one date. Respects Mandala's 8-children limit with the existing error handling.
- **Details sheet**: a Schedule section gains a switch between weekdays and specific dates, with a mini month picker (multi-select) for the latter. Due date field unchanged.
- **Today screen**: includes Date-scheduled Goals due today with their Checklist.
- **Backups**: bump the backup version; Schedule entries carry the new shape; older versions import with their weekday entries unchanged. Import validation accepts both shapes.
- **Data migration**: existing weekday entries stay valid as they are; no destructive migration.
- **Glossary**: Date schedule, Due date and Calendar are already defined in GLOSSARY.md; use those terms.

## Testing Decisions

- A good test drives external behaviour: given Goals, a Schedule and Checks, assert what the Calendar entries, day statuses and Checks allow. No assertions on component internals or storage details.
- **Seam 1 (domain)**: the Calendar read model plus the generalised due-ness/status/Streak functions, tested with plain snapshots. Prior art: daily.test.ts, monthGrid.test.ts, statsView.test.ts.
- **Seam 2 (UI)**: one screen-level test of the Calendar page through the in-memory repository: open a day, tick a due Goal, check a date-scheduled Goal, add a Goal to a day. Prior art: Daily.test.tsx, GoalStats.test.tsx, DetailsSheet.test.tsx.
- Backup round-trip and old-version import: extend backup.test.ts.
- Cover edge cases: missed date stays missed; late Check allowed, future Check refused; Goal with children; kind switch mid-history; deleting a Goal with history; no Streak for Date schedules.

## Out of Scope

- Weekday-repeating Daily goals on the Calendar.
- Rolling unfinished day goals over to the next day.
- Recurrence beyond weekdays or explicit dates (monthly, every N days).
- Times of day, reminders and notifications.
- Calendar sync or import and export (ics).
- A week or agenda view; month grid only.
- Supabase sync (M3).

## Further Notes

- The Daily goals roll-up assumption in PROJECT_NOTES still applies: a Goal counts toward ancestors' progress only when its requirement for the day is met.
- Dragging a Goal between days on the grid is a possible later addition.
