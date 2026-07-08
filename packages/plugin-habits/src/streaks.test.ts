import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, computeStreaks, dateKeyToDate, toDateKey, todayKey } from "./streaks";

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

describe("todayKey", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("returns the UTC date key for the current instant", () => {
    vi.setSystemTime(new Date("2026-07-04T15:00:00Z"));
    expect(todayKey()).toBe("2026-07-04");
  });
});

describe("computeStreaks", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("returns zero streaks for no check-ins", () => {
    expect(computeStreaks([])).toEqual({ current: 0, best: 0 });
  });

  it("counts a single check-in today as a current streak of 1", () => {
    vi.setSystemTime(new Date("2026-07-04T12:00:00Z"));
    expect(computeStreaks([new Date("2026-07-04T08:00:00Z")])).toEqual({
      current: 1,
      best: 1,
    });
  });

  it("keeps the streak alive if yesterday was checked in but today isn't yet", () => {
    vi.setSystemTime(new Date("2026-07-04T09:00:00Z"));
    const dates = [new Date("2026-07-02T08:00:00Z"), new Date("2026-07-03T08:00:00Z")];
    expect(computeStreaks(dates)).toEqual({ current: 2, best: 2 });
  });

  it("breaks the current streak once a day is missed entirely", () => {
    vi.setSystemTime(new Date("2026-07-05T12:00:00Z"));
    // Checked in on 07-01, 07-02, then a gap, so "today" (07-05) has no run.
    const dates = [new Date("2026-07-01T08:00:00Z"), new Date("2026-07-02T08:00:00Z")];
    expect(computeStreaks(dates)).toEqual({ current: 0, best: 2 });
  });

  it("tracks best streak separately from a shorter current streak", () => {
    vi.setSystemTime(new Date("2026-07-10T12:00:00Z"));
    const dates = [
      "2026-07-01",
      "2026-07-02",
      "2026-07-03",
      "2026-07-04", // best run of 4, then a gap
      "2026-07-09",
      "2026-07-10", // current run of 2
    ].map(dateKeyToDate);
    expect(computeStreaks(dates)).toEqual({ current: 2, best: 4 });
  });

  it("de-duplicates multiple check-ins on the same day", () => {
    vi.setSystemTime(new Date("2026-07-04T20:00:00Z"));
    const dates = [
      new Date("2026-07-04T08:00:00Z"),
      new Date("2026-07-04T09:00:00Z"),
      new Date("2026-07-04T10:00:00Z"),
    ];
    expect(computeStreaks(dates)).toEqual({ current: 1, best: 1 });
  });
});
