# 10: Real-device performance check

**What to build:** Seed 1,000 and 10,000 goals and measure frame rate while panning and zooming on a mid-range Android and on iOS Safari. Record results; if under 60 fps on Android, switch to the Canvas 2D plus DOM overlay fallback or log a follow-up. Also check whether Safari-tab data carries into the installed iOS app.

**Blocked by:** 04 (Done and progress), 05 (Details sheet and colors), 06 (Moving goals), 07 (Routines and Today view)

**Status:** ready-for-agent

- [ ] Measured fps recorded for both sizes on both platforms
- [ ] Go/no-go decision on the DOM renderer written down
- [ ] iOS touch behavior and install-data carryover findings recorded in the notes
