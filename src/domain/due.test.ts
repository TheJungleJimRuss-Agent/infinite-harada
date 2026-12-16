import { describe, expect, it } from "vitest";
import { formatDue, isOverdue, isValidDueDate, todayLocal } from "./due";

describe("todayLocal", () => {
  it("formats the local date as YYYY-MM-DD with padding", () => {
    expect(todayLocal(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(todayLocal(new Date(2026, 11, 31, 0, 0))).toBe("2026-12-31");
  });
});

describe("isOverdue", () => {
  it("is true when due before today and not done", () => {
    expect(isOverdue("2026-12-14", false, "2026-12-15")).toBe(true);
  });
  it("is false on the due day itself and before it", () => {
    expect(isOverdue("2026-12-15", false, "2026-12-15")).toBe(false);
    expect(isOverdue("2026-12-16", false, "2026-12-15")).toBe(false);
  });
  it("is false when done, even if past due", () => {
    expect(isOverdue("2020-01-01", true, "2026-12-15")).toBe(false);
  });
  it("is false with no or malformed due date", () => {
    expect(isOverdue(undefined, false, "2026-12-15")).toBe(false);
    expect(isOverdue("", false, "2026-12-15")).toBe(false);
    expect(isOverdue("soon", false, "2026-12-15")).toBe(false);
  });
  it("compares across month and year boundaries", () => {
    expect(isOverdue("2025-12-31", false, "2026-01-01")).toBe(true);
    expect(isOverdue("2026-02-01", false, "2026-01-31")).toBe(false);
  });
});

describe("isValidDueDate", () => {
  it("accepts real calendar dates only", () => {
    expect(isValidDueDate("2026-02-28")).toBe(true);
    expect(isValidDueDate("2026-02-30")).toBe(false);
    expect(isValidDueDate("2026-2-3")).toBe(false);
    expect(isValidDueDate("")).toBe(false);
  });
});

describe("formatDue", () => {
  it("formats a date-only string without timezone shift", () => {
    expect(formatDue("2026-03-09", "en-US")).toBe("Mar 9, 2026");
  });
  it("returns the input when invalid", () => {
    expect(formatDue("nope", "en-US")).toBe("nope");
  });
});
