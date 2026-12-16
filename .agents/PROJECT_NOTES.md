# Project Notes

## Status
2026-12-16: M1 tickets 01-08 and 10 done (10 = desktop proxy, perf in docs/perf-m1.md); 09 open only for update-toast data check. Live on GitHub Pages.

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
2. Deploy a small change, then confirm update toast keeps data on the installed app (closes ticket 09). Optionally feel-test 1k/10k goals on phone.
