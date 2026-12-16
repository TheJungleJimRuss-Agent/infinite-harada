# 01: Project scaffold and data layer

**What to build:** A booting Vite + React + TypeScript app with Vitest, a Dexie-backed `Repository` interface (Map, Goal, Routine, RoutineCheck with stable IDs and timestamps, migrations from v1), and a tree/slot logic module (children per goal, slot 0-7, subtree operations) built test-first. Saves and loads a map in IndexedDB.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] App boots and renders a placeholder
- [x] Repository saves and reloads a Map and Goals across page reloads
- [x] Tree and slot logic covered by Vitest (max 8 children, unique slots, subtree traversal)
- [x] Supabase can later replace Dexie behind the interface without touching callers
