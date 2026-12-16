---
title: Data safety, export and persistence
type: grilling
status: closed
assignee: alex
blocked-by: []
---

## Question

Local-only storage can be evicted by the browser before cloud sync exists (see [research/pwa-offline-storage.md](../research/pwa-offline-storage.md)). Decide which safeguards are in M1:

- Whole-database JSON export and import (it is in the draft spec, but was not picked as a function): in or out?
- Ask the browser for persistent storage (`persist()`), and when: first save or a Settings toggle? Show its state in the UI?
- An install-to-Home-Screen nudge, especially for iOS, and what it says.
- How the app reacts to a failed write (quota or eviction) so the user is never silently losing goals.

## Resolution (closed)

User delegated ("you decide"); all four safeguards are in M1:
- Whole-database JSON export and import in Settings.
- `navigator.storage.persist()` requested at the first real save; state shown in Settings; a denial is not an error.
- Install-to-Home-Screen nudge, strongest wording on iOS (Safari tabs lose data after 7 idle days).
- A visible banner on any failed write (quota or otherwise); never a silent loss.
