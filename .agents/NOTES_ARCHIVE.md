# InfiniteHarada — notes archive
> Finished milestones, newest first. Moved here from `PROJECT_NOTES.md`; never deleted.

## 2026-12-15: Daily goals (replaces Routines)
Any goal can be a Daily goal: its children are a per-day Checklist on a Schedule (every day or chosen weekdays), shown on Today and on canvas cards. History model: per-date DailyChecks, a dated Schedule log, RemovedItem records for deleted items. New Statistics page (overall and per-goal Streaks, 7/30/all-time rates, year heatmap, month calendar with past-day fixes, per-item breakdown). Routines code, tables and tests removed; the Dexie v3 upgrade drops the legacy tables, and backup v3 imports older files while ignoring legacy routines. Date helpers moved from routines.ts to dates.ts. Spec and tickets: .agents/issues/daily-goals/.

## 2026-12-16: M1 complete
Tickets 01-10 done (10 = desktop proxy only). Live on GitHub Pages (GitHub Actions; repo TheJungleJimRuss-Agent/infinite-harada). Stack: Vite + React + TS, Dexie, vite-plugin-pwa, Vitest. M1 perf in docs/perf-m1.md. Wayfinding map: docs/wayfinder/map.md (build-ready M1 spec). Pending on-device: iOS data carryover, update-toast data check.
