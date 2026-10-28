/**
 * The browser's own "YYYY-MM-DD" -- the server never decides what day it is
 * for the user (ROADMAP P16). Sent with `setStatus` so a completion is
 * dated in the user's timezone.
 */
export function todayLocalKey(): string {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${m}-${d}`;
}
