import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { describeSettings } from "@repo/plugin-contract";
import { pomodoroRouter } from "./router";
import { pomodoroSettings } from "./settings";

// vi.mock factories can only reference vi.hoisted() bindings, since the
// mock call itself is hoisted above this file's imports.
const { db } = vi.hoisted(() => ({
  db: {
    pomodoroSession: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    // Read by getPluginSettings (@repo/core-plugins) for session lengths.
    pluginSetting: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock("@repo/db", () => ({ db }));

function callerFor(userId: string) {
  return pomodoroRouter.createCaller({
    session: { userId, roles: [], permissions: [] },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-07-04T12:00:00Z"));
  vi.clearAllMocks();
  db.pluginSetting.findMany.mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("status", () => {
  it("computes completedToday from the caller-supplied dayStart, not the server clock", async () => {
    db.pomodoroSession.findFirst.mockResolvedValue(null);
    db.pomodoroSession.count.mockResolvedValue(3);

    // The server clock is faked to 2026-07-04T12:00:00Z (see beforeEach),
    // but the caller reports a different local day entirely — the query
    // must follow the caller, not `new Date()`.
    const dayStart = new Date("2026-07-05T00:00:00.000Z");
    const result = await callerFor("u1").status({ dayStart });

    expect(db.pomodoroSession.count).toHaveBeenCalledWith({
      where: {
        ownerId: "u1",
        phase: "WORK",
        completed: true,
        completedAt: { gte: dayStart, lt: new Date("2026-07-06T00:00:00.000Z") },
      },
    });
    expect(result.completedToday).toBe(3);
  });

  it("returns the caller's active session", async () => {
    db.pomodoroSession.findFirst.mockResolvedValue({ id: "s1" });
    db.pomodoroSession.count.mockResolvedValue(0);

    const result = await callerFor("u1").status({
      dayStart: new Date("2026-07-04T00:00:00.000Z"),
    });

    expect(result.active).toEqual({ id: "s1" });
  });
});

describe("start", () => {
  it("rejects starting a new session while one is already active", async () => {
    db.pomodoroSession.findFirst.mockResolvedValue({ id: "existing" });

    await expect(callerFor("u1").start()).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(db.pomodoroSession.create).not.toHaveBeenCalled();
  });

  it("creates a WORK session when none is active", async () => {
    db.pomodoroSession.findFirst.mockResolvedValue(null);
    db.pomodoroSession.create.mockResolvedValue({ id: "new" });

    await callerFor("u1").start();

    expect(db.pomodoroSession.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ ownerId: "u1", phase: "WORK", durationSec: 25 * 60 }),
    });
  });
});

describe("settings", () => {
  it("uses the user's focus length over the global default", async () => {
    db.pomodoroSession.findFirst.mockResolvedValue(null);
    db.pluginSetting.findMany.mockResolvedValue([
      { scope: "global", values: { workMinutes: 30, breakMinutes: 10 } },
      { scope: "u1", values: { workMinutes: 50 } },
    ]);
    db.pomodoroSession.create.mockImplementation(({ data }) => data);

    await callerFor("u1").start();

    expect(db.pomodoroSession.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ durationSec: 50 * 60 }),
    });
  });

  it("is a schema the host can render a form for", () => {
    expect(describeSettings(pomodoroSettings).map(f => f.key)).toEqual([
      "workMinutes",
      "breakMinutes",
    ]);
  });
});

describe("complete", () => {
  it("throws NOT_FOUND for a session owned by another user (never FORBIDDEN)", async () => {
    db.pomodoroSession.findUnique.mockResolvedValue({ id: "s1", ownerId: "someone-else" });

    await expect(callerFor("u1").complete({ id: "s1" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("throws NOT_FOUND for a session that doesn't exist, identically to a foreign one", async () => {
    db.pomodoroSession.findUnique.mockResolvedValue(null);

    const err = await callerFor("u1")
      .complete({ id: "missing" })
      .catch((e: TRPCError) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("NOT_FOUND");
  });

  it("rejects completing a session whose planned end hasn't passed yet", async () => {
    db.pomodoroSession.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: "u1",
      completedAt: null,
      phase: "WORK",
      startedAt: new Date("2026-07-04T12:00:00Z"),
      durationSec: 25 * 60,
    });

    await expect(callerFor("u1").complete({ id: "s1" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(db.pomodoroSession.update).not.toHaveBeenCalled();
  });

  it("rejects completing a session that already ended", async () => {
    db.pomodoroSession.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: "u1",
      completedAt: new Date("2026-07-04T11:00:00Z"),
      phase: "WORK",
      startedAt: new Date("2026-07-04T10:00:00Z"),
      durationSec: 25 * 60,
    });

    await expect(callerFor("u1").complete({ id: "s1" })).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("completes a finished WORK session and auto-starts a BREAK", async () => {
    db.pomodoroSession.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: "u1",
      completedAt: null,
      phase: "WORK",
      startedAt: new Date("2026-07-04T11:00:00Z"), // 25 min ago -> plannedEnd is now
      durationSec: 25 * 60,
    });
    db.pomodoroSession.update.mockResolvedValue({});
    db.pomodoroSession.create.mockResolvedValue({ id: "s2", phase: "BREAK" });

    await callerFor("u1").complete({ id: "s1" });

    expect(db.pomodoroSession.update).toHaveBeenCalledWith({
      where: { id: "s1" },
      data: expect.objectContaining({ completed: true }),
    });
    expect(db.pomodoroSession.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ ownerId: "u1", phase: "BREAK", durationSec: 5 * 60 }),
    });
  });

  it("completes a finished BREAK session and auto-starts the next WORK", async () => {
    db.pomodoroSession.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: "u1",
      completedAt: null,
      phase: "BREAK",
      startedAt: new Date("2026-07-04T11:55:00Z"), // 5 min ago -> plannedEnd is now
      durationSec: 5 * 60,
    });
    db.pomodoroSession.update.mockResolvedValue({});
    db.pomodoroSession.create.mockResolvedValue({ id: "s2", phase: "WORK" });

    await callerFor("u1").complete({ id: "s1" });

    expect(db.pomodoroSession.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ phase: "WORK", durationSec: 25 * 60 }),
    });
  });
});

describe("stop", () => {
  it("throws NOT_FOUND for a session owned by another user", async () => {
    db.pomodoroSession.findUnique.mockResolvedValue({ id: "s1", ownerId: "someone-else" });

    await expect(callerFor("u1").stop({ id: "s1" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("ends the session without marking it completed and without starting a new one", async () => {
    db.pomodoroSession.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: "u1",
      completedAt: null,
    });
    db.pomodoroSession.update.mockResolvedValue({});

    await callerFor("u1").stop({ id: "s1" });

    expect(db.pomodoroSession.update).toHaveBeenCalledWith({
      where: { id: "s1" },
      data: { completedAt: expect.any(Date), completed: false },
    });
    expect(db.pomodoroSession.create).not.toHaveBeenCalled();
  });
});
