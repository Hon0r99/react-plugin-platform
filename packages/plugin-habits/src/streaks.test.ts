import { describe, expect, it } from "vitest";
import { addDays, computeStreaks, dateKeyToDate, toDateKey } from "./streaks";

describe("toDateKey / dateKeyToDate", () => {
  it("formats a date as YYYY-MM-DD in UTC", () => {
    expect(toDateKey(new Date("2026-07-04T23:59:00Z"))).toBe("2026-07-04");
    expect(toDateKey(new Date("2026-07-05T00:00:00Z"))).toBe("2026-07-05");
  });

  it("round-trips through dateKeyToDate at UTC midnight", () => {
    expect(dateKeyToDate("2026-07-04").toISOString()).toBe("2026-07-04T00:00:00.000Z");
    expect(toDateKey(dateKeyToDate("2026-07-04"))).toBe("2026-07-04");
  });
});

describe("addDays", () => {
  it("adds and subtracts calendar days", () => {
    const base = new Date("2026-07-04T12:00:00Z");
    expect(toDateKey(addDays(base, 1))).toBe("2026-07-05");
    expect(toDateKey(addDays(base, -1))).toBe("2026-07-03");
  });

  it("rolls over month and year boundaries", () => {
    expect(toDateKey(addDays(new Date("2026-01-31T00:00:00Z"), 1))).toBe("2026-02-01");
    expect(toDateKey(addDays(new Date("2026-12-31T00:00:00Z"), 1))).toBe("2027-01-01");
  });
});

// `computeStreaks` takes `today` as a plain argument (see ROADMAP.md P16)
// instead of reading the system clock, so these tests pass explicit date
// keys instead of faking system time.
describe("computeStreaks", () => {
  it("returns zero streaks for no check-ins", () => {
    expect(computeStreaks([], "2026-07-04")).toEqual({ current: 0, best: 0 });
  });

  it("counts a single check-in today as a current streak of 1", () => {
    expect(computeStreaks([new Date("2026-07-04T08:00:00Z")], "2026-07-04")).toEqual({
      current: 1,
      best: 1,
    });
  });

  it("keeps the streak alive if yesterday was checked in but today isn't yet", () => {
    const dates = [new Date("2026-07-02T08:00:00Z"), new Date("2026-07-03T08:00:00Z")];
    expect(computeStreaks(dates, "2026-07-04")).toEqual({ current: 2, best: 2 });
  });

  it("breaks the current streak once a day is missed entirely", () => {
    // Checked in on 07-01, 07-02, then a gap, so "today" (07-05) has no run.
    const dates = [new Date("2026-07-01T08:00:00Z"), new Date("2026-07-02T08:00:00Z")];
    expect(computeStreaks(dates, "2026-07-05")).toEqual({ current: 0, best: 2 });
  });

  it("tracks best streak separately from a shorter current streak", () => {
    const dates = [
      "2026-07-01",
      "2026-07-02",
      "2026-07-03",
      "2026-07-04", // best run of 4, then a gap
      "2026-07-09",
      "2026-07-10", // current run of 2
    ].map(dateKeyToDate);
    expect(computeStreaks(dates, "2026-07-10")).toEqual({ current: 2, best: 4 });
  });

  it("de-duplicates multiple check-ins on the same day", () => {
    const dates = [
      new Date("2026-07-04T08:00:00Z"),
      new Date("2026-07-04T09:00:00Z"),
      new Date("2026-07-04T10:00:00Z"),
    ];
    expect(computeStreaks(dates, "2026-07-04")).toEqual({ current: 1, best: 1 });
  });
});
