/**
 * "YYYY-MM-DD" date-key helpers, always computed from the caller's local
 * clock (these only ever run in the browser — see README.md). Deliberately
 * not the server's notion of "today" (see ROADMAP.md P16): the client picks
 * the date key once and it becomes the URL segment / DB key, so there's no
 * server-side "what day is it" computation to disagree with the client.
 */

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function shiftDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number) as [number, number, number];
  const shifted = new Date(y, m - 1, d);
  shifted.setDate(shifted.getDate() + days);
  return toDateKey(shifted);
}
