# 03: Mandala canvas

**What to build:** A zoomable, pannable canvas showing a map's root goal as a 3x3 grid with each cell nesting its own sub-grid to unlimited depth. Pinch and wheel zoom, drag pan, double-tap zooms 3x, semantic zoom (small cells collapse to blocks, text appears when large enough), off-screen culling. Cell text is editable and new goals persist. Based on the zoom prototype.

**Blocked by:** 01 (Project scaffold and data layer), 02 (Home screen and map management)

**Status:** done

- [x] Pinch/wheel zoom and pan work with touch and mouse
- [x] Double-tap zooms 3x at the tap point
- [x] Cells collapse and expand by size; live DOM stays bounded when deep
- [x] Entering and editing goal text persists across reload
- [x] Layout correct at phone and desktop widths
