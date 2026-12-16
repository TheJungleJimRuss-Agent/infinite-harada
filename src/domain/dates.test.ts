import { describe, expect, it } from "vitest";
import { ALL_WEEKDAYS, addDays, dateKey, msUntilNextMidnight, parseDateKey, weekdayOf } from "./dates";

// 2026-12-14 is a Monday.
describe("dates", () => {
  it("weekdayOf and addDays use local calendar days", () => {
    expect(weekdayOf("2026-12-14")).toBe(1);
    expect(weekdayOf("2026-12-13")).toBe(0);
    expect(weekdayOf(new Date(2026, 11, 16))).toBe(3);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
  it("dateKey and parseDateKey round-trip", () => {
    expect(dateKey(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(dateKey(parseDateKey("2026-12-14"))).toBe("2026-12-14");
  });
  it("msUntilNextMidnight rolls over at local midnight with an injectable now", () => {
    expect(msUntilNextMidnight(new Date(2026, 11, 14, 23, 59, 0))).toBe(60_000);
    expect(msUntilNextMidnight(new Date(2026, 11, 14, 0, 0, 0))).toBe(24 * 3600_000);
  });
  it("ALL_WEEKDAYS covers Sunday to Saturday", () => {
    expect(ALL_WEEKDAYS).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});
