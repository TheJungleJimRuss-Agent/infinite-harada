---
title: Daily routine checklists
type: grilling
status: closed
assignee: alex
blocked-by: []
---

## Question

Harada's recurring daily habits. Decide:

- What a routine is: a recurring item attached to a goal? Separate from the 8 action cells, or one of them?
- Recurrence: daily only, or weekdays/custom? Where does the day roll over (midnight local time)?
- Tracking: per-day check-off history, streaks, a "today" view across all goals? How is it shown on the canvas?
- Relationship to done and progress: does a routine count toward its goal's yellow/green roll-up, and how?
- Data cost: how much history is stored locally?

## Resolution (closed)

- **What:** a recurring item attached to any goal, separate from the 8 action cells (takes no grid slot).
- **Recurrence:** daily or chosen weekdays; the day rolls over at local midnight. No custom schedules in M1.
- **Tracking:** a Today view across all goals with check-off, a streak per routine, and a small badge on the canvas cell.
- **Roll-up:** none. Routines never affect a goal's progress or done state.
- **Data cost (my call, not asked):** store one completed-date string per check-off; tiny, kept indefinitely, included in JSON export.
