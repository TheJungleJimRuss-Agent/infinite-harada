# 05: Collapse

**What to build:** A Goal with children can be Collapsed so its descendants hide; it still shows done/total progress; the state is saved per Goal and Layout and culling ignore hidden Goals.

**Blocked by:** 03

**Status:** done

- [x] Collapse toggle on Goals with children; state persists across reloads
- [x] Collapsed Goal shows its progress; hidden descendants are not drawn or laid out
- [x] Domain tests for Layout with collapsed branches; verified in browser
