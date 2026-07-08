import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isLockedOut, recordFailure, recordSuccess } from "./rateLimit";

// Each test uses its own key so state doesn't leak across tests via the
// module-level Map.
let keyCounter = 0;
function freshKey(): string {
  keyCounter += 1;
  return `user${keyCounter}@example.com`;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-07-09T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("isLockedOut", () => {
  it("is false for a key with no recorded attempts", () => {
    expect(isLockedOut(freshKey())).toBe(false);
  });
});

describe("recordFailure", () => {
  it("does not lock out before the 5th consecutive failure", () => {
    const key = freshKey();
    for (let i = 0; i < 4; i++) recordFailure(key);
    expect(isLockedOut(key)).toBe(false);
  });

  it("locks out on the 5th consecutive failure", () => {
    const key = freshKey();
    for (let i = 0; i < 5; i++) recordFailure(key);
    expect(isLockedOut(key)).toBe(true);
  });

  it("does not extend the lockout window on further failures while locked", () => {
    const key = freshKey();
    for (let i = 0; i < 5; i++) recordFailure(key);
    expect(isLockedOut(key)).toBe(true);

    vi.advanceTimersByTime(59_000);
    recordFailure(key); // attacker keeps guessing while locked
    expect(isLockedOut(key)).toBe(true);

    vi.advanceTimersByTime(2_000); // now 61s past the original lock
    expect(isLockedOut(key)).toBe(false);
  });

  it("requires 5 fresh failures to re-lock after the lockout expires", () => {
    const key = freshKey();
    for (let i = 0; i < 5; i++) recordFailure(key);
    vi.advanceTimersByTime(60_001);
    expect(isLockedOut(key)).toBe(false);

    for (let i = 0; i < 4; i++) recordFailure(key);
    expect(isLockedOut(key)).toBe(false);

    recordFailure(key);
    expect(isLockedOut(key)).toBe(true);
  });
});

describe("recordSuccess", () => {
  it("clears the failure count so lockout no longer applies", () => {
    const key = freshKey();
    for (let i = 0; i < 4; i++) recordFailure(key);
    recordSuccess(key);

    recordFailure(key);
    expect(isLockedOut(key)).toBe(false); // back to failure #1, not #5
  });
});
