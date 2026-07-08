import type { DateKey } from "./streaks";

/**
 * Client-local "YYYY-MM-DD" date-key helpers — deliberately separate from
 * streaks.ts's `toDateKey`/`addDays`, which are UTC-only by design (they're
 * shared with the router). This module answers "what day is it for the
 * person looking at the screen" and only ever runs in the browser; see
 * ROADMAP.md P16. The server never computes "today" for itself — the
 * client always supplies it, sourced from here, to `list({ today })` and
 * `toggleCheckin({ today, ... })`.
 */

export function toLocalDateKey(date: Date): DateKey {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayLocalKey(): DateKey {
  return toLocalDateKey(new Date());
}

export function addLocalDays(dateKey: DateKey, days: number): DateKey {
  const [y, m, d] = dateKey.split("-").map(Number) as [number, number, number];
  const shifted = new Date(y, m - 1, d);
  shifted.setDate(shifted.getDate() + days);
  return toLocalDateKey(shifted);
}
