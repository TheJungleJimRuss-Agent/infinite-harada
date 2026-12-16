# Project Notes

## Status
2026-12-16: Today is now one pan/zoom canvas (src/ui/DailyCanvas.tsx, todayLayout.ts): every due Daily goal is a mandala/tree island, grouped by map. 2026-12-15: Daily goals feature complete (replaces Routines; Statistics page added). M2 (Free-form) complete, perf checked on desktop proxy only (docs/perf-m2.md). M1 and Daily goals history in the archive.

## Current goal
Plan M3: Supabase accounts and sync (last-write-wins per goal). Real-phone perf check of Free-form still pending (user).

## Active decisions
- Brand: "Waffle Goals" (display name only). Waffle palette in src/styles.css (syrup accent, batter bg, blueberry progress). Internal ids kept on purpose: IndexedDB "infinite-harada", repo/Pages path /infinite-harada/.
- Web PWA now, Capacitor later. Local-first, Supabase sync in M2/M3.
- Per-map mode: Mandala (3x3) or Free-form.
- Daily goals history model: per-date Checks (`DailyCheck`), a dated Schedule log per Daily goal (latest entry on or before a date applies; null = off), and RemovedItem records for deleted Checklist items. Past days never get rewritten. Pure logic in src/domain/daily.ts; date helpers in src/domain/dates.ts. Backups v3 carry this data; older backups' legacy routines are ignored on import (intentional, tested). Terms in GLOSSARY.md.
- Stack proposal: Vite + React + TS, Dexie, vite-plugin-pwa, Vitest.

## Gotchas
- crypto.randomUUID needs a secure context; use newId() from src/domain/id.ts.
- LAN HTTP test host (vite preview --host) cannot register the service worker.

## Next steps
1. Live at https://thejunglejimruss-agent.github.io/infinite-harada/. On your phone: pan/zoom a 1,000-goal Free-form map; 5k at 4x CPU stutters at fit view in the desktop proxy (perf-m2.md).
2. Optional: iOS data carryover check. Then plan M3.
3. Review the Daily goals roll-up assumption (a Daily goal counts toward ancestors' progress only when today's requirement is met; ignored when nothing is due), see .agents/issues/daily-goals/spec.md.
