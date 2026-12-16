# InfiniteHarada

A zoomable canvas of nested goals. A person breaks a big goal into smaller goals, and zooms in and out to move between levels.

## Language

**Map**:
One goal tree with a title, drawn on its own canvas. A Map has exactly one Mode.
_Avoid_: Board, project, document

**Goal**:
A single node in a Map's tree, with text, a done state and one parent (except the root).
_Avoid_: Task, node, cell, card (those name how a Goal is drawn, not what it is)

**Root goal**:
The Goal at the top of a Map; it has no parent.
_Avoid_: Center, main goal

**Mode**:
How a Map arranges its Goals: Mandala or Free-form.
_Avoid_: Type, layout (Layout means auto-placement in Free-form)

**Mandala**:
A Mode where every Goal has at most 8 children, each in a numbered slot around it, as in a Harada grid.
_Avoid_: Grid mode, 3x3

**Free-form**:
A Mode where a Goal can have any number of children, shown as a mind-map with connector lines.
_Avoid_: Mind-map mode, freeform

**Slot**:
One of the 8 numbered positions around a Goal in Mandala.
_Avoid_: Position, index

**Layout**:
The automatic radial placement of Goals in a Free-form Map, with the Root goal in the center and children fanning outward.
_Avoid_: Auto-arrange

**Depth scale**:
In Free-form, how large a Goal's card is relative to the Root goal's: `max(0.25, 0.75^depth)` (100%, 75%, 56%, 42%, 32%, then 25%). Everything drawn on the card scales with it. Mandala has no Depth scale.
_Avoid_: Zoom level, card size (zoom is the camera; this is per Goal)

**Pin**:
A Goal the person dragged by hand in Free-form, so Layout no longer places it. Dragging a Goal moves its whole subtree; only the dragged Goal is pinned.
_Avoid_: Lock, fix

**Re-layout**:
Clearing every Pin in a Map so Layout places all Goals again.
_Avoid_: Reset

**Collapse**:
Folding a Free-form Goal so its descendants are hidden; it still shows its progress.
_Avoid_: Hide, minimize

**Daily goal**:
A Goal marked to be completed on each day of its Schedule, which is either repeating weekdays or specific dates. Its Checklist must be fully checked for the day to be a Complete day. A Daily goal may sit inside another Daily goal.
_Avoid_: Routine (the old separate recurring item, now removed), habit

**Checklist**:
The items a Daily goal asks for on a given date: its direct children that existed that date, or the Daily goal itself when it has no children. A child that is itself a Daily goal is checked when its own day is complete.
_Avoid_: Task list, subtasks

**Check**:
Ticking one Checklist item for one date. On a child of a Daily goal it replaces the permanent done state. Any past date on which the item was due can be checked or unchecked, never a future date.
_Avoid_: Check-off, tick (those name the gesture)

**Schedule**:
When a Daily goal is due: either weekdays (all seven by default) or one or more specific dates, never both. Changes are dated, so past days are judged by the Schedule in effect then.
_Avoid_: Recurrence, frequency

**Date schedule**:
A Schedule made of specific dates, for a Goal to be done on those days only. A date that passes unfinished stays missed (it does not roll over) and can still be checked late. It has no Streak.
_Avoid_: One-off, scheduled day (a due date is a different thing)

**Due date**:
An optional "finish by" date on a Goal, completed with the Goal's normal done state and overdue once passed. Not part of a Schedule.
_Avoid_: Deadline

**Calendar**:
The page showing a month grid across all Maps with Goals due or scheduled on each day. A day can be opened to complete its Goals or add a new Goal scheduled for it. Daily goals on a weekday Schedule are not shown.
_Avoid_: Planner, agenda

**Complete day**:
A date on which a Daily goal was due and every item of its Checklist is checked. Dates when it was not due are skipped, neither complete nor missed.
_Avoid_: Done day, success

**Streak**:
The number of Complete days in a row for a Daily goal, skipping dates it was not due. An unfinished today does not break it.
_Avoid_: Chain

**Statistics**:
The page showing Streaks, completion rate, a calendar heatmap and a per-item breakdown of Daily goals' history.
_Avoid_: Stats screen, analytics

**Conversion**:
Changing a Map's Mode. Mandala to Free-form always works; Free-form to Mandala works only when every Goal has 8 or fewer children. Data belonging to the old Mode is discarded.
_Avoid_: Switch, migrate
