---
title: Goal details and color conflicts
type: grilling
status: closed
assignee: alex
blocked-by: []
---

## Question

Goals get notes, a due date and a color. Decide:

- Notes: plain text or rich? Where edited (sheet, inline)? Length limits?
- Due date: date only or time too? How are overdue and upcoming shown? Does a parent inherit or show the earliest child date? Any reminders (assumed no)?
- User color vs status color: done turns green and parents turn yellowish, so what does a user-picked color do? Border/tag only, or a fill that status overrides? Palette size?

## Resolution (closed)

- **Notes:** plain text, edited in a bottom details sheet (long-press or a details button).
- **Due date:** date only, no time, no reminders. Overdue is shown in red. Parents inherit nothing.
- **Colors:** status is shown as the cell **border** (yellow for progress, green for done, red for overdue). The user-picked color is the cell **fill**. This changes ticket 01's wording, where status was a fill: its rules (progress, done, roll-up) stand, only the rendering moves to the border.
- Still to settle in the spec: palette size (suggest about 8 pale fills), and contrast so text stays readable on every fill. Status must also show "3/8" and a check icon, not color alone.
