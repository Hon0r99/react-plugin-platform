/**
 * The client's local calendar day, expressed as a real instant (not an
 * abstract date key) — the server compares `completedAt` against this
 * value directly and never computes "what day is it" on its own (see
 * ROADMAP.md P16). Local time is deliberate: a "completed today" counter
 * that flips over at UTC midnight instead of the user's own midnight is
 * exactly the bug P16 describes.
 */
export function startOfLocalDay(date: Date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
