# 09: PWA install and offline

**What to build:** The app installs to the home screen and works offline. `vite-plugin-pwa` with `generateSW` and prompt-style updates: 'update available' and 'offline ready' toasts, outdated caches cleaned, pending writes flushed before updating. An install nudge appears (strongest on iOS).

**Blocked by:** 02 (Home screen and map management)

**Status:** partial: all verified on device except update-toast-without-data-loss (needs a second deploy)

- [x] Passes installability on Android Chrome
- [x] Loads and edits fully offline after first visit
- [ ] Update toast appears for a new build and applies without data loss
- [x] Install nudge shown and dismissible
