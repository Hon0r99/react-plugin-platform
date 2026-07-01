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

export function todayKey(): DateKey {
  return toDateKey(new Date());
}

export function computeStreaks(dates: Date[]): { current: number; best: number } {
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
  let cursor = new Date();
  // If today isn't checked in yet, the streak isn't broken until the day
  // ends — start counting from yesterday instead.
  if (!keys.has(toDateKey(cursor))) cursor = addDays(cursor, -1);
  while (keys.has(toDateKey(cursor))) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  return { current, best };
}
