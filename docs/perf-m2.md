# M2 performance check (Free-form, desktop proxy)

**Not real-device data.** Measured in headless Chrome on a Mac, 2026-12-16 (production build, `vite preview`). The 4x CPU throttle is only a rough stand-in for a mid-range Android. A **real-phone check is still pending for the user.** Script: `scripts/perf-measure-ff.mjs` (reuses `scripts/seed-perf.mjs`; maps seeded as Free-form via IndexedDB).

## Method
Free-form maps of 1,000 goals (depth 14) and 5,000 goals (depth 19), desktop 1280x800. Scripted mouse-drag pan (circles, ~2 s) at fit view and zoomed in, 12 + 28 wheel notches in, 40 notches out. Frame times from `requestAnimationFrame` deltas. Layout compute timed in Node 24 (no throttle) on random trees, 12 runs.

## Frame times
| Config | Dataset | Result |
|---|---|---|
| 1x | 1k | 60 fps in every scenario, max frame 16.8 ms, 0 frames over 33 ms |
| 1x | 5k | 60 fps in every scenario, max 16.8 ms, 0 over 33 ms |
| 4x CPU | 1k | 59-60 fps; one 33.3 ms frame in one run, 0 over 33 ms in the other |
| 4x CPU | 5k | **Degraded at fit view and mid zoom:** pan at fit 22.5 fps (p50 33 ms, p95 83 ms, max 100 ms, 61 long frames of 126); zoom in 34-46 fps (p95 83 ms, 7-8 over 33 ms); zoom out 48 fps (p95 67-83 ms, 6 over 33 ms). Pan zoomed in: 60 fps |

Initial load: 1k 66-68 ms (1x), 155-166 ms (4x); 5k 124-162 ms (1x), 388-398 ms (4x).

## Layout compute (`computeLayout`, Node, 1x)
1,000 goals: ~0.5 ms median (max 2 ms). 5,000 goals: ~3 ms median (max 5 ms). Even at roughly 4x this is about 12 ms for 5k, so Layout is not the bottleneck.

## Rendered DOM nodes
| Dataset | Fit to screen | Zoomed in |
|---|---|---|
| 1k | 1,002 (1,000 `.ff-block`) | 2-4 |
| 5k | 5,002 (5,000 `.ff-block`) | 2-10 |

"Zoomed in" was sampled at the screen centre after 12 notches and after 40; the centre landed in gaps, so these are low counts. Cards are culled by viewport, but at fit view every goal is drawn as a small `.ff-block` div, so DOM size grows linearly with goal count there (plus an edge path of ~24 KB for 1k, ~118 KB for 5k).

## Conclusion
**Keep the DOM renderer for M2.** 1,000 goals holds 60 fps even at 4x CPU, and 5,000 is smooth at 1x and whenever zoomed in. The one weak spot is the fit-to-screen view of 5,000 goals under 4x CPU, where 5,000 block divs and the long edge path cause 33-100 ms frames. That size is far above the 1,000-goal target.

Possible follow-up if a real phone stutters at fit view (not done, no app source changed): at tiny scales, draw blocks and edges on one canvas, or skip blocks below a pixel size and show only the top few depths.

## Still on-device
- [ ] Free-form pan/zoom smoothness with 1,000 goals on a real phone (user)
- [ ] Optional: 5,000 goals at fit view on a real phone
