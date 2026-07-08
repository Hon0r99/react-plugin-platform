type Entry = { failures: number; lockedUntil: number };

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000; // 1 minute

/**
 * In-memory login-attempt tracker, keyed by lowercased email. Good enough
 * to stop a naive unlimited-guess script against this single-instance
 * app (see ROADMAP.md P6) -- it resets on server restart and doesn't
 * share state across instances, so a real multi-instance deployment
 * would want this backed by Redis or similar instead.
 */
const attempts = new Map<string, Entry>();

export function isLockedOut(key: string): boolean {
  const entry = attempts.get(key);
  return entry != null && entry.lockedUntil > Date.now();
}

export function recordFailure(key: string): void {
  const entry = attempts.get(key) ?? { failures: 0, lockedUntil: 0 };
  if (entry.lockedUntil > Date.now()) return; // already locked, don't extend it further
  entry.failures += 1;
  if (entry.failures >= MAX_ATTEMPTS) {
    entry.lockedUntil = Date.now() + LOCKOUT_MS;
    entry.failures = 0;
  }
  attempts.set(key, entry);
}

export function recordSuccess(key: string): void {
  attempts.delete(key);
}
