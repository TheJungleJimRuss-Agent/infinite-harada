# 02: Calendar page

**What to build:** A new top-level Calendar page beside Today and Statistics. A month grid across all Maps with markers on days that have Goals due (due date) or Date-scheduled. Month navigation, a today button, today highlighted. Tapping a day opens a panel listing its Goals labelled by Map: due-date Goals (normal done state, overdue shown) and Date-scheduled Goals (day status and Checklist progress), both completable from the panel. Weekday-repeating Daily goals are not shown. Updates at midnight; usable on a phone.

**Blocked by:** 01 Date schedule on a Daily goal

**Status:** ready-for-agent

- [ ] Route and navigation entry for the Calendar
- [ ] Month grid with day markers, month navigation, today button
- [ ] Day panel lists due-date and Date-scheduled Goals with their Map
- [ ] Tick a due-date Goal and check a Date-scheduled Goal for that date, including late Checks; future dates refused
- [ ] Overdue and missed states visible on grid and panel
- [ ] Pure read model tested at the domain seam; one screen-level UI test (Daily.test.tsx style)
