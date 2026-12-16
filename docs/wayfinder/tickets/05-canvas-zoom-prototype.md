---
title: Canvas zoom feel
type: prototype
status: closed
assignee: claude
blocked-by: []
---

## Question

Make a cheap, rough, touch-friendly prototype of the nested 3x3 canvas to react to: pinch/drag, zooming into a cell to see its sub-grid, parent-to-child connector lines, and semantic zoom (titles only when far out, full text close up). Decide how it should look and behave on a phone: how deep one view shows at once, how tapping vs double-tapping vs long-pressing works, and whether connectors read clearly. Link the prototype as an asset in the resolution.

Build it with the approach from [research/rendering-approach.md](../research/rendering-approach.md) (DOM cells + SVG connectors, own pointer handler, culling) and use it to measure what the research could not: frame rate at 1,000 and 10,000 goals on a mid-range Android, text crispness after zoom, and iOS touch behavior.

## Prototype (built, awaiting user reaction)

Asset: [prototype/zoom.html](../prototype/zoom.html), one file, open it in a phone browser. Drag to pan, pinch or wheel to zoom, tap a cell to toggle done, double-tap to zoom 3x, Depth button changes how many levels nest (1-9), Home resets. Cells nest inside their parent cell (a fractal mandala), 7 levels by default (about 4.8M procedural cells, none stored).

Measured on desktop (not a phone): live DOM stays 40 to 335 elements from 1x to 2000x zoom, render about 1 ms per frame, 60 fps. Text is crisp at every zoom because the whole view is re-laid-out each frame in screen pixels instead of CSS-scaled. Off-screen cells are culled; cells under 14 px collapse to solid status blocks; text appears above 26 px.

Not done: parent-to-child connector lines (nesting inside the cell replaces them; an "outside" layout with connectors is untested), a real Android or iOS measurement, and the long-press gesture. Open for the user: does nesting read clearly on a phone, and is tap-to-toggle plus double-tap-to-zoom right?

## Resolution (closed)

User tried [prototype/zoom.html](../prototype/zoom.html) on a phone: works well. Decisions: cells nest inside their parent cell (fractal mandala), no connector lines in M1; DOM cells re-laid-out each frame in screen pixels with culling, tiny cells collapse to status blocks, text above about 26 px; tap toggles done, double-tap zooms 3x, pinch/drag pan and zoom. Long-press is left to ticket 03. Frame-rate numbers at 1,000 and 10,000 real goals and iOS touch behavior remain unmeasured.
