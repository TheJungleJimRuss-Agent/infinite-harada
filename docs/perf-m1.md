# M1 performance check (desktop proxy)

**Not real-device data.** Measured in headless Chrome 159 on a Mac, 2026-12-15. The 4x CPU throttle is only a rough stand-in for a mid-range Android. Scripts: `scripts/seed-perf.mjs`, `scripts/perf-measure.mjs`.

## Method
Production build (`vite preview`), seeded maps of 1,000 goals (max depth 14) and 10,000 goals (max depth 20). Per config: scripted pan at fit view, zoom in to max depth, pan at depth, zoom out. Frame times from `requestAnimationFrame` deltas.

## Results (all runs 60 fps unless noted)
| Config | Dataset | Worst p95 frame | Frames over 33 ms | Peak live DOM |
|---|---|---|---|---|
| Desktop 1x | 1k | 16.8 ms | 0 | 756 |
| Desktop 1x | 10k | 16.8 ms | 0 | 1,374 |
| Desktop 4x CPU | 1k | 16.8 ms | 0 | 756 |
| Desktop 4x CPU | 10k | 16.7 ms | 2 of ~3,000 (zoom in), 2 of ~1,800 (zoom out, 59.8 fps) | 1,374 |
| Phone 375x812 touch, 1x | 1k | 16.8 ms | 0 | 196 |
| Phone 375x812 touch, 1x | 10k | not measured | - | - |
| Phone, 4x CPU | 1k / 10k | not measured | - | - |

Initial load of the seeded map: 66 to 183 ms.

## Conclusion
The DOM renderer holds 60 fps with bounded DOM (a few hundred to ~1,400 elements) even at 10,000 goals and 4x CPU throttling, with only isolated 33 ms frames. **Keep the DOM renderer; no switch to Canvas 2D is indicated by this proxy.**

## Limits
- The run was stopped before the last two phone configs (10k goals; 4x CPU). A different GPU/compositor on a real phone is not modelled.
- Real-device fps at 1k/10k, and iOS touch behaviour, remain to be confirmed by feel on your phone. Reopen as a new ticket if it stutters.

## Still on-device (checklist)
- [x] Install, offline, install nudge (Android, verified by user 2026-12-16)
- [x] Basic touch: pinch, pan, long-press drag, edit (user smoke test)
- [ ] Smoothness at 1,000 / 10,000 goals on the phone
- [ ] Safari-tab data carrying into the installed iOS app
- [ ] Update toast keeps data (needs a second deploy)
