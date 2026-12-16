---
title: Done and progress colors
type: grilling
status: closed
assignee: alex
blocked-by: []
---

## Question

You want any goal or sub-goal markable as done (turns green), and a parent to turn yellowish showing how many of its sub-goals are complete. Settle the rules:

- Is "done" set by hand on any goal, or does a parent become done automatically when all children are done? Can a parent be marked done while children are not?
- What counts toward a parent's progress: direct children only, or every descendant? Equal weight per goal, or weighted by depth?
- Color mapping: how does the yellow scale from empty to full, and exactly when does it become green? How is "no children yet" shown?
- Does completing/uncompleting a goal affect its children (cascade) or only ancestors' roll-up?

## Resolution (closed)

- **Leaf goals** (no children) are checked done by hand and turn green.
- **Parent goals** turn green automatically when every direct child is done. A parent that gains a new, not-done child stops being green and goes back to yellow.
- **Parent tap is a shortcut**: tapping a parent checks every descendant done (whole subtree turns green). Tapping a green parent again clears the whole subtree. Unchecking a single child only rolls ancestors back down; it never touches siblings or the parent's other children.
- **Progress** = done direct children out of direct children (e.g. 3 of 8). Each child's own color already reflects its subtree, so it nests.
- **Colors**: not done and no progress = neutral. Progress above 0 = pale yellow that deepens smoothly as the fraction grows. 100% = green. A goal with no children that is not done = neutral.
- Settled in conversation with the user, with one conflict reconciled: the user picked both "parent can't be checked by hand" and "checking a parent checks all children", and confirmed the shortcut reading above.
- Follow-ups for the spec: exact color values and accessibility (not relying on color alone, e.g. also show "3/8" and a check icon) belong with Visual identity.
