---
title: PWA offline and storage
type: research
status: closed
assignee: research-subagent
blocked-by: []
---

## Question

For an installable, offline-capable PWA that stores user data locally in IndexedDB (Dexie): what are the install requirements and behavior on Android Chrome, and the limits on iOS Safari (home-screen install, storage eviction after inactivity, persistent storage requests, quota)? What does vite-plugin-pwa give us (service worker strategy, update prompts), and what must we do so local data is not silently lost before cloud sync exists? Findings go to `research/pwa-offline-storage.md`.

## Resolution (closed)

Findings: [research/pwa-offline-storage.md](../research/pwa-offline-storage.md). IndexedDB is best-effort and can be evicted; Safari deletes script-writable data after 7 days without interaction, but Home Screen web apps are exempt. Quota (about 60% of disk) is not a practical limit. Android Chrome installs from a valid manifest over HTTPS; iOS is manual Add to Home Screen only. vite-plugin-pwa: use `generateSW` with the default `prompt` update mode, not `autoUpdate`. To avoid silent data loss before cloud sync: whole-database JSON export/import, a `persist()` request at a user gesture, an install nudge (strongest on iOS), catch `QuotaExceededError`, flush writes before updating the service worker, Dexie migrations, stable IDs and timestamps on records. Open: whether Safari-tab data carries into the installed iOS app (test on a real device). This is the subagent's report, not yet user-reviewed.
