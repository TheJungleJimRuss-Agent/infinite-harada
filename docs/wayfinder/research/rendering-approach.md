# Rendering approach for the zoomable mandala canvas

Ticket: `docs/wayfinder/tickets/06-research-canvas-rendering.md`. Researched 2026-11-14.

## Recommendation (short)

1. **Render with the DOM, not `<canvas>`**: HTML elements for cells (real text, free editing, accessibility, IME) and one SVG layer for connector lines, all inside a single wrapper that carries the pan/zoom transform.
2. **Never render everything.** Use semantic zoom plus culling: draw only grids that intersect the viewport (with a margin) and are large enough on screen to matter. Far-out grids collapse to a titles-only or solid block. This bounds the live DOM to tens of grids at any zoom, whether the map holds 1,000 or 10,000 goals. This matters more than the SVG vs canvas choice.
3. **Pan/zoom: own pointer-event handler (about 100 lines), optionally using d3-zoom only for the transform math.** Set `touch-action: none` on the canvas. Skip React-wrapper libraries (react-zoom-pan-pinch) and anvaka/panzoom; they add little for this use and take over touch events.
4. **Crisp text:** during a gesture, apply only a compositor `transform` (cheap, can be slightly soft). When the gesture settles, re-render at the new scale (commit the scale into layout or font-size, or re-rasterize) so text is sharp at rest. This "transform while moving, re-render when settled" step is the standard answer to blur-under-scale. It is engineering knowledge, not backed by a primary source I could fetch (see Open questions).
5. **Fallback if the prototype (ticket 05) misses 60 fps on a mid-range Android device:** move the cell layer to Canvas 2D (redrawn each frame at true scale, DPR-aware) with a DOM overlay for the one cell being edited. Keep the same culling/LOD logic, so the switch is contained.

I found no primary-source benchmarks for 1,000 or 10,000 goals; those numbers must come from the prototype. Treat the frame-rate claims below as unverified expectations.

## Comparison

| Option | Text crispness | Pinch smoothness | Scale limits | Fit for this app |
|---|---|---|---|---|
| **HTML/CSS transforms** on a wrapper | Sharp at rest if re-rendered after the gesture; transform-scaled layers may be resampled mid-gesture | `transform` and `opacity` are compositor-friendly, so gesture frames avoid layout/paint ([Chrome](https://developer.chrome.com/blog/hardware-accelerated-animations)) | Cost scales with live DOM nodes, so culling is required | Best: editing, a11y, text selection, IME come free |
| **SVG** (all in one `<svg>`) | Vector, sharp at any zoom; `vector-effect: non-scaling-stroke` keeps connector width constant ([MDN](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/vector-effect)) | Every element is a DOM node; large trees get slow to update | Same node-count problem as HTML, plus weaker text layout/wrapping | Good for connectors only; poor for wrapped, editable text |
| **Canvas 2D** | Always crisp if redrawn at true scale with a DPR-sized backing store ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio)) | Full redraw each frame; fine with culling and batching ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas)) | Backing-store size limits on iOS (below); no DOM nodes to scale | Scales best, but you rebuild hit-testing, text editing, a11y, wrapping |
| **WebGL (e.g. PixiJS)** | Text needs bitmap/SDF tricks | Highest ceiling | GPU memory management | Overkill for a tree of text cells ([PixiJS](https://github.com/pixijs/pixijs/blob/dev/README.md): WebGL and WebGPU renderers; performance claims are its own) |

## Pan/zoom helpers

- **None (own handler).** Track pointers by `pointerId` in a Map, compute pinch scale as the ratio of current to starting finger distance, set `touch-action: none`, and `setPointerCapture` ([MDN multi-touch](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events/Multi-touch_interaction), [touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action)). Note: MDN's multi-touch page shows the pointer cache and `touch-action: none`, but not pinch math; the ratio approach is standard practice, not stated there.
- **d3-zoom.** DOM-agnostic. Supports touch pinch, wheel, and trackpad pinch (wheel with `ctrlKey`, which its default `wheelDelta` multiplies by 10). Gives `scaleExtent`, a `filter`, and a transform you apply as a CSS `translate(...) scale(...)` with `transform-origin: 0 0`, or to a canvas context ([d3-zoom](https://d3js.org/d3-zoom)). Its docs do not mention `touch-action`; set it yourself. It `preventDefault`s touchmove. A good option if you want tested gesture math, at a small bundle cost.
- **anvaka/panzoom** (MIT): pinch supported, but it calls `preventDefault`/stops propagation on touch inside the container by default, and its README warns to test on iOS ([repo](https://github.com/anvaka/panzoom)).
- **react-zoom-pan-pinch** (MIT): wraps DOM content with mobile/touchpad gestures; the README does not describe its transform mechanism or blur behavior, and offers paid commercial support ([repo](https://github.com/BetterTyped/react-zoom-pan-pinch)). Poor fit for custom semantic zoom.

## Virtualization of off-screen grids

- Compute visibility from the transform and each grid's world rectangle yourself (cheap for a tree with known layout). This also drives LOD: skip grids whose on-screen size is below a threshold.
- `IntersectionObserver` with a positive `rootMargin` can mount/unmount placeholders ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver)), but its callbacks are asynchronous, so they can lag a fast pinch. Prefer synchronous culling in the render loop.
- `content-visibility: auto` plus `contain-intrinsic-size` skips layout and paint of off-screen subtrees and keeps them in the DOM and accessibility tree; Baseline "newly available" since Sept 2024 ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/content-visibility)). Useful as a cheap extra, but it is designed for scrolling documents; verify it behaves well under a transformed container.
- `contain: layout paint style` limits layout/style/paint work to each grid's subtree ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/contain)). Note it creates a stacking context and a containing block for fixed/absolute descendants.
- `will-change: transform`: MDN says to use it as a last resort, apply it just before a change and remove it afterwards, and never on large subtrees, because it increases memory use ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/will-change)). So toggle it on the wrapper only during gestures.

## Known pitfalls

- **Text blur under CSS scale.** A composited layer is rasterized at some scale and then magnified by the compositor, so heavy zoom-in looks soft until re-rasterization. Mitigation: re-render/commit scale after the gesture settles. No primary source fetched for this behavior; confirm on real devices.
- **Canvas DPR blur.** Size the backing store as CSS size x `devicePixelRatio`, then `ctx.scale(dpr, dpr)` ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio)). `devicePixelRatio` changes with page zoom or moving displays, not pinch zoom; re-run sizing via a `matchMedia` resolution listener.
- **Canvas size limits (iOS Safari).** WebKit refuses canvases over 16,777,216 pixels (console message "Canvas area exceeds the maximum limit"), per WebKit layout-test expectations ([example](https://webkit.googlesource.com/WebKit/+/470ae38ff3e05759f8b4fd56c07fa7f7d393ece2/LayoutTests/platform/ios/fast/canvas/canvas-too-large-to-draw-expected.txt)). A viewport-sized canvas (not a world-sized one) avoids this. One blog reports a higher limit in iOS 18, unconfirmed by Apple ([source](https://lionpuro-com.pages.dev/posts/canvas-is-finally-usable-on-safari)).
- **Browser gesture conflicts.** The browser handles pan/pinch unless `touch-action` says otherwise; you then get `pointercancel` mid-gesture. Changing `touch-action` mid-gesture has no effect ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action)). `touch-action: none` disables native page zoom, a low-vision accessibility cost MDN flags; offer on-screen zoom buttons and keyboard zoom.
- **iOS Safari.** `gesturestart`/`gesturechange` are WebKit-proprietary, non-standard events ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Element/gesturestart_event)). Use Pointer Events plus `touch-action: none` first; add `gesturestart` `preventDefault` only if testing on a real iPhone shows page zoom leaking through. MDN lists `touch-action` as Baseline widely available since 2019, but I could not read the per-value Safari table; test `pinch-zoom`/`pan-*` on device.
- **Double-tap.** `touch-action: manipulation` removes browser double-tap zoom and the click delay, which matters because the spec uses double-tap to zoom to a cell ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action)). With `none` you must implement double-tap yourself.
- **Hairlines.** Use `vector-effect: non-scaling-stroke` so connector lines do not become thick or vanish with zoom.
- **Canvas micro-optimizations** (when needed): avoid sub-pixel coordinates, batch lines into one path, avoid `shadowBlur`, use `{ alpha: false }`, cache static content on offscreen canvases, `requestAnimationFrame` only ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas)).

## 1,000 vs 10,000 goals

Unmeasured. Reasoning only: a mandala is a tree; with semantic zoom the on-screen set at any moment is one grid at full detail (9 cells), its neighbors at lower detail, and ancestors as thin context. Even a 10,000-goal map keeps well under a few hundred visible nodes if culling and LOD are done. Without culling, 10,000 goals means about 10,000 DOM cells plus lines, which would not hold 60 fps on mid-range Android in any DOM-based approach.

## Open questions

- Real frame times on a mid-range Android Chrome device with 1,000 and 10,000 goals (feeds ticket 05 prototype): DOM+culling vs Canvas 2D.
- Exact blur behavior of Chrome Android and iOS Safari when scaling a promoted layer containing text; no primary source found. Measure in the prototype.
- Per-value `touch-action` support in iOS Safari (MDN compatibility table was not readable via fetch); verify on device or via WebKit docs.
- Whether `content-visibility: auto` cooperates with an ancestor `transform` during pinch; test.
- Whether the free-form mode (M2, arbitrary node positions, unlimited children) needs a spatial index (quadtree) for culling; not required for the fixed mandala layout.
- Current iOS Safari canvas size limit (16.7M px vs a reported higher value in iOS 18).
