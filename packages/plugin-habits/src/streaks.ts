/**
 * Pure date/streak helpers — no framework or db dependency, usable from
 * both the router (computing streaks) and the client (building the
 * heatmap grid) without pulling in server-only code.
 */

export type DateKey = string; // "YYYY-MM-DD", always UTC

export function toDateKey(date: Date): DateKey {
  return date.toISOString().slice(0, 10);
}

export function dateKeyToDate(key: DateKey): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

// No `todayKey()` here on purpose (see ROADMAP.md P16): this module is
// shared by the router and is UTC-only by design, so a "what day is it
// right now" helper here would silently reintroduce a server-computed,
// non-local "today". `computeStreaks` below takes `today` as a parameter
// instead — callers (the router) get it from the client, never from their
// own clock. The client's *own* notion of "today" lives in
// `localDate.ts`, a deliberately separate, local-time-only module.

// `dates` is whatever history the caller passes in — the router bounds it
// to a rolling window (see MAX_HISTORY_DAYS in router.ts, ROADMAP.md P17),
// so `best` here means "best streak within that window", not all-time.
export function computeStreaks(
  dates: Date[],
  today: DateKey
): { current: number; best: number } {
  const keys = new Set(dates.map(toDateKey));
  if (keys.size === 0) return { current: 0, best: 0 };

  const sortedKeys = [...keys].sort();
  let best = 0;
  let run = 0;
  let previous: DateKey | null = null;
  for (const key of sortedKeys) {
    run = previous && toDateKey(addDays(dateKeyToDate(previous), 1)) === key ? run + 1 : 1;
    best = Math.max(best, run);
    previous = key;
  }

  let current = 0;
  let cursorKey = today;
  // If today isn't checked in yet, the streak isn't broken until the day
  // ends — start counting from yesterday instead.
  if (!keys.has(cursorKey)) cursorKey = toDateKey(addDays(dateKeyToDate(cursorKey), -1));
  while (keys.has(cursorKey)) {
    current += 1;
    cursorKey = toDateKey(addDays(dateKeyToDate(cursorKey), -1));
  }

  return { current, best };
}
