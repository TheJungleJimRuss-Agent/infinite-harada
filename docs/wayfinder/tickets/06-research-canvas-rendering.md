---
title: Rendering approach
type: research
status: closed
assignee: research-subagent
blocked-by: []
---

## Question

For a zoomable, pannable canvas of nested 3x3 grids with connector lines, touch-first on Android Chrome and later iOS Safari: compare SVG, HTML/CSS transforms and HTML canvas, and pan/zoom helpers (d3-zoom, pinch-zoom libraries, none). Which holds smooth 60fps pinch zoom and crisp text at every zoom level with, say, 1,000 and 10,000 goals? What are the known pitfalls (text blur under CSS scale, iOS gesture conflicts, virtualization of off-screen grids)? Findings go to `research/rendering-approach.md`.

## Resolution (closed)

Findings: [research/rendering-approach.md](../research/rendering-approach.md). Recommendation: DOM (HTML) cells plus one SVG layer for connectors inside a single transformed wrapper; cull off-screen grids and drop detail on tiny ones (bounds live nodes whether the map has 1,000 or 10,000 goals); own Pointer Events pan/zoom handler with `touch-action: none` (d3-zoom optional for gesture math); compositor `transform` during the gesture, re-render at the new scale once it settles; Canvas 2D plus a DOM overlay is the fallback if mid-range Android misses 60fps. Caveats: no primary benchmarks for the 1,000/10,000 counts and no primary source for text blur under scale, so the prototype must measure; iOS `touch-action` support and `content-visibility` under a transformed ancestor are untested. This is the subagent's report, not yet user-reviewed.
