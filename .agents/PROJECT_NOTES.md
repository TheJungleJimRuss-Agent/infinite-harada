# Project Notes

## Status
2026-12-16: M1 tickets 01-08 done; 09 partial (needs HTTPS device checks); 10 desktop proxy run, real-device check pending. Phone smoke test over LAN HTTP: 'everything looks good'.

## Current goal
Build InfiniteHarada: a zoomable canvas of nested Harada goal grids (PWA, Android first).

## Active decisions
- Web PWA now, Capacitor later. Local-first, Supabase sync in M2/M3.
- Per-map mode: Mandala (3x3) or Free-form.
- Stack proposal: Vite + React + TS, Dexie, vite-plugin-pwa, Vitest.

## Gotchas
- crypto.randomUUID needs a secure context; use newId() from src/domain/id.ts.
- LAN HTTP test host (vite preview --host) cannot register the service worker.

## Wayfinding
Map: docs/wayfinder/map.md (local markdown tracker). Destination: build-ready M1 spec. 7 tickets; 2 research running.

## Next steps
1. Live at https://thejunglejimruss-agent.github.io/infinite-harada/ (GitHub Actions; repo TheJungleJimRuss-Agent/infinite-harada). Run ticket 09 device checks there.
2. Ticket 10: real-device fps at 1k/10k goals; see docs/perf-m1.md when ready.
