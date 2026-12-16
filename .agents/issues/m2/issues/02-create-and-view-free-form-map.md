# 02: Create and view a Free-form map

**What to build:** Choose Mandala or Free-form in the New Map dialog (default Mandala), and open a Free-form map to see its root Goal and any children in a radial Layout with connector lines, on the pan/zoom canvas with semantic zoom and culling.

**Blocked by:** 01

**Status:** done

- [x] New Map dialog has a Mode choice; Home shows each map's Mode
- [x] Radial Layout is deterministic, root centered, no card overlap for trees up to 200 goals, fixed-size cards with clipped text
- [x] Connectors drawn in one culled layer; pan, pinch, double-tap zoom, semantic zoom as in Mandala
- [x] Layout unit tests incl. a 1,000-goal timing check; verified in browser at phone and desktop widths
