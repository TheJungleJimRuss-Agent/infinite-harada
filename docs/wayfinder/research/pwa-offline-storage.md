# PWA offline and storage (ticket 07)

Researched 2026-11-14 against primary sources (MDN, web.dev, WebKit, vite-plugin-pwa, Dexie docs).

## Recommendation

1. **Treat IndexedDB as best-effort until cloud sync exists.** Every browser may evict it under storage pressure, and Safari may delete it after inactivity. The app must give users their own way to back up data (JSON export and import) and say so in the UI.
2. **Call `navigator.storage.persist()`** at a meaningful moment: the first time the user saves real data, or from a Settings toggle. Never call it on page load. Check `persisted()` first and show the result. Chrome and Safari decide silently (heuristics: engagement, install, notifications), so a denial is normal and must not be treated as an error.
3. **On iOS, push users to Add to Home Screen.** Safari's 7-day inactivity deletion does not apply to installed home-screen web apps, and WebKit's `persist()` heuristics favor them. A plain Safari tab is the riskiest place for data.
4. **Use vite-plugin-pwa with `registerType: 'prompt'` (default) and `generateSW`.** Do not use `autoUpdate`: it reloads open tabs and can drop unsaved input. Show an "update available" toast via `onNeedRefresh` and an "offline ready" toast via `onOfflineReady`. Keep `cleanupOutdatedCaches` on.
5. **Never assume a write succeeded.** Wrap Dexie writes in try/catch for `QuotaExceededError`, and show `navigator.storage.estimate()` in Settings.
6. **Add a manifest that satisfies Chrome's install criteria** (below) and an `apple-touch-icon`, so both platforms install cleanly.
7. **Version Dexie schemas** and keep any service worker update from changing the DB schema while old tabs are open (with `prompt`, the user controls when the new version takes over).

## Install requirements

### Android Chrome
Chrome fires `beforeinstallprompt` and shows install UI only when all are true ([web.dev install criteria](https://web.dev/articles/install-criteria)):
- Not already installed.
- User has tapped or clicked the page at least once and spent at least 30 seconds on it.
- Served over HTTPS.
- Manifest has `name` or `short_name`, `icons` (192 px and 512 px), `start_url`, `display` of `standalone`, `fullscreen`, `minimal-ui` or `window-controls-overlay`, and no `prefer_related_applications: true`.
- That page does not list a service worker as an install requirement. We need one anyway for offline use.

We can capture `beforeinstallprompt` to show our own install button. Screenshots and a description in the manifest give a richer install dialog (recommended by the same page).

### iOS Safari
Source: [WebKit, Web Push for Web Apps on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
- There is no install prompt event. The user must use Share, then Add to Home Screen.
- With a manifest `display` of `standalone` or `fullscreen`, the site opens as its own web app. Without a manifest (or web-app meta tag), it is saved as a bookmark that opens in the default browser (iOS 16.4+).
- Icons: manifest icons are supported since iOS 15.4. `apple-touch-icon` in the HTML head takes precedence if both exist.
- From iOS 16.4, Add to Home Screen is also offered from third-party browsers that have the browser entitlement.
- We need our own in-app hint explaining how to add to the home screen.

## Storage limits and eviction

Sources: [MDN, Storage quotas and eviction criteria](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), [WebKit, Updates to Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/).

| Browser | Per-origin quota | Notes |
|---|---|---|
| Chromium (Android Chrome) | 60% of total disk | Same for best-effort and persistent. |
| Safari 17+ (iOS 17, macOS 14), browser app | up to 60% of disk | Overall cap 80% of disk. |
| Safari 17+, Home Screen web app | Same as browser app | Per WebKit. |
| Safari, non-browser embedded WebViews | up to 15% of disk | Overall cap 20%. |
| Firefox | smaller of 10% of disk or 10 GiB (best-effort) | Persistent: up to 50% of disk. Not our primary target. |

- Quotas are based on total disk size, not free space. For a Harada-style app (small text records) quota is not a practical concern. Eviction is.
- **Best-effort is the default.** The browser can delete an origin's data when the device is under storage pressure (least recently used origin first) or when the browser's global cap is exceeded. Persistent origins are skipped.
- **Eviction is all-or-nothing per origin.** IndexedDB, Cache API and service worker data go together.
- MDN says Chrome's research found best-effort data is very rarely deleted for regularly visited sites.
- **Safari inactivity rule.** With tracking prevention on, an origin with no user interaction for 7 days of browser use has its script-writable data deleted. The [WebKit tracking prevention page](https://webkit.org/tracking-prevention/) lists IndexedDB, LocalStorage, SessionStorage, and service worker registrations and caches as covered. Home screen web apps are exempt, and their data is kept separate from Safari's.
- **Writes over quota** fail with `QuotaExceededError` (IndexedDB, Cache, OPFS). Catch it and surface it to the user.
- `navigator.storage.estimate()` returns approximate usage and quota only.
- Private browsing: quotas may differ, and data is typically deleted when the session ends.

## Persistent storage requests

Sources: [web.dev, Persistent storage](https://web.dev/articles/persistent-storage), [MDN storage page above](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), [Dexie, StorageManager](https://dexie.org/docs/StorageManager), [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/).

- `navigator.storage.persist()` requests persistent mode. `persisted()` checks the current state.
- **Chrome/Chromium:** no prompt. Granted silently based on site engagement, whether the site is installed or bookmarked, and notification permission. A denial can be retried later.
- **Safari:** no prompt. WebKit says it uses heuristics such as whether the site is opened as a Home Screen Web App.
- **Firefox:** shows a permission prompt.
- Ask at a meaningful moment tied to a user action (save, Settings), not on page load. Do not re-ask repeatedly after a denial.
- There is no API to give persistence back up. Only the user can remove it in site settings.
- Dexie's page notes that server sync makes eviction acceptable because data can be restored. That is not true for us until cloud sync exists.

## What vite-plugin-pwa gives us

Sources: [Guide](https://vite-pwa-org.netlify.app/guide/), [Service worker strategies](https://vite-pwa-org.netlify.app/guide/service-worker-strategies-and-behaviors.html), [Auto update](https://vite-pwa-org.netlify.app/guide/auto-update.html), [Prompt for update](https://vite-pwa-org.netlify.app/guide/prompt-for-update.html).

- Generates the web app manifest (injected into the entry), the service worker (via `workbox-build`) and a registration script.
- **Strategies:** `generateSW` (default; plugin writes the SW, no SW code needed) or `injectManifest` (we write a custom SW and the plugin injects the precache list). `generateSW` is enough for an app shell that is fully precached.
- **Precache:** each asset has a revision (MD5 of content), so unchanged files keep their revision across builds. After an update both old and new assets sit in the cache until `cleanupOutdatedCaches` removes the old ones. With `generateSW` this is on by default, and the docs strongly advise leaving it on.
- **`registerType`:**
  - `prompt` (documented as the default behavior): the user decides when to update. Recommended for apps with forms. Import `registerSW` from `virtual:pwa-register`, handle `onNeedRefresh` (show refresh/cancel) and `onOfflineReady` (show an OK message), and call the returned `updateSW()` on refresh.
  - `autoUpdate`: forces `skipWaiting` and `clientsClaim` to true, and open tabs are reloaded. The docs warn users can lose unsaved input in any open window, and that switching later from `autoUpdate` to `prompt` can be difficult, so decide before production.
- `devOptions: { enabled: true }` allows testing the manifest and SW in dev.
- SSR/SSG: not relevant to a plain Vite SPA, but the docs say to load `registerSW` from a separate module guarded by a window check.

## What we must do so local data is not silently lost

1. **Export and import.** A JSON export (and import) of the whole Dexie database, reachable from Settings. Remind the user periodically (for example after N edits since the last export) and flag it prominently on iOS in a browser tab.
2. **Persistence.** Request `persist()` as above and display the state ("Storage: protected / not protected").
3. **Install nudge.** Prompt installation on both platforms, with extra emphasis on iOS (Safari 7-day rule).
4. **Quota handling.** Catch `QuotaExceededError` on every write path; show estimated usage.
5. **Safe updates.** Use `prompt` mode so a new service worker never reloads a tab mid-edit. Flush pending writes before calling `updateSW()`.
6. **Dexie schema migrations.** Use `db.version(n).stores(...)` upgrades, and never drop stores without migrating.
7. **Write durability.** Await each Dexie transaction before confirming a save to the user.
8. **Plan for sync.** Design records with stable IDs and timestamps now so cloud sync can restore evicted data later.

## Open questions

- Exact Safari behavior for a home-screen app's data: WebKit says the home screen domain is exempt from the 7-day cap and separate from Safari. Neither source states whether data entered in a Safari tab carries over to the installed app. Treat it as not carried over, and test on a real device.
- The WebKit sources fetched did not describe the exact `persist()` heuristics beyond "such as whether the site is opened as a Home Screen Web App". Real-device testing needed.
- Whether we need `injectManifest` (custom SW) later for background sync, push or a custom runtime-cache policy. Not needed for MVP.
- Workbox runtime-caching and `navigateFallback` defaults were not covered by the vite-plugin-pwa pages read here. Check Workbox docs when configuring the SPA fallback.
- iOS version targets: the quota and persist behavior described applies to iOS 17+. Behavior on older versions is not covered here.
- The MDN page cites both 5 MiB Web Storage limits and an overall 10 MiB statement. Irrelevant for IndexedDB, but do not use `localStorage` for anything important.
