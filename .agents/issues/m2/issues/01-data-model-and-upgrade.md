# 01: Data model and upgrade

**What to build:** Goals can carry pinned and collapsed flags, the child limit depends on the Map's Mode (8 in Mandala, unlimited in Free-form), existing data upgrades without loss, and backups round-trip the new fields while old backups still import.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Existing Mandala maps open unchanged after the Dexie upgrade; new fields default to off
- [x] Child limit and add-child rules are Mode-aware; Mandala-only move/swap stays Mandala-only
- [x] createMap accepts a Mode
- [x] Backup export version bumped and includes new fields; old-version backups import with defaults
- [x] Domain, repository and backup tests pass; tsc clean
