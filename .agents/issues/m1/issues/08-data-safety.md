# 08: Data safety

**What to build:** Settings (behind the gear on home) offers whole-database JSON export and import, including routines and checks. Request `navigator.storage.persist()` at the first real save and show its state plus `storage.estimate()`. Any failed write shows a visible banner; a persist denial is not an error.

**Blocked by:** 02 (Home screen and map management)

**Status:** done

- [x] Export then import into an empty database round-trips all data
- [x] Import validates and refuses malformed files without damaging data
- [x] Persist state and usage shown in Settings
- [x] Simulated write failure shows the banner
