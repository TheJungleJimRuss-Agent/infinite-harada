---
title: Moving and reordering goals
type: grilling
status: closed
assignee: alex
blocked-by: []
---

## Question

Decide how goals move within the 3x3 structure:

- Operations: swap two cells in one grid, move a goal into an empty slot, move a goal (with its whole subtree) under a different parent. Which of these are in M1?
- What happens when the target slot is occupied (swap vs refuse)? Can a goal move to a grid not currently on screen?
- The touch gesture (long-press and drag, or a "move" action) and how it behaves while zoomed. Depends on what the canvas zoom prototype shows.
- Do progress roll-ups recompute immediately after a move?

## Resolution (closed)

- **Operations in M1:** swap two cells in one grid, and move a goal into an empty slot in the same grid. Moving a goal with its subtree to a different parent is out of M1.
- **Occupied target:** swap; each goal keeps its subtree.
- **Gesture:** long-press lifts the cell, then drag; plain drag still pans.
- **Targets:** only cells visible on screen; zoom out to reach another grid in view. Within one grid the roll-up does not change, so no recompute is needed.
