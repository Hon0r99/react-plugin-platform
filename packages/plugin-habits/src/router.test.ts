import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { habitsRouter } from "./router";

const { db } = vi.hoisted(() => ({
  db: {
    habit: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
    },
    habitCheckin: {
      findUnique: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

vi.mock("@repo/db", () => ({ db }));

function callerFor(userId: string) {
  return habitsRouter.createCaller({
    session: { userId, roles: [], permissions: [] },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("toggleCheckin", () => {
  it("throws NOT_FOUND for a habit owned by another user", async () => {
    db.habit.findUnique.mockResolvedValue({ id: "h1", ownerId: "someone-else" });

    await expect(
      callerFor("u1").toggleCheckin({ habitId: "h1", date: "2026-07-04", today: "2026-07-04" })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("rejects a date after the caller-supplied today, without consulting the server clock", async () => {
    db.habit.findUnique.mockResolvedValue({ id: "h1", ownerId: "u1" });

    const err = await callerFor("u1")
      .toggleCheckin({ habitId: "h1", date: "2026-07-05", today: "2026-07-04" })
      .catch((e: TRPCError) => e);

    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("BAD_REQUEST");
    expect(db.habitCheckin.findUnique).not.toHaveBeenCalled();
  });

  it("allows a date equal to today", async () => {
    db.habit.findUnique.mockResolvedValue({ id: "h1", ownerId: "u1" });
    db.habitCheckin.findUnique.mockResolvedValue(null);
    db.habitCheckin.create.mockResolvedValue({ id: "c1" });

    const result = await callerFor("u1").toggleCheckin({
      habitId: "h1",
      date: "2026-07-04",
      today: "2026-07-04",
    });

    expect(result).toEqual({ checked: true });
    expect(db.habitCheckin.create).toHaveBeenCalled();
  });

  it("toggles off an existing checkin", async () => {
    db.habit.findUnique.mockResolvedValue({ id: "h1", ownerId: "u1" });
    db.habitCheckin.findUnique.mockResolvedValue({ id: "c1" });
    db.habitCheckin.delete.mockResolvedValue({ id: "c1" });

    const result = await callerFor("u1").toggleCheckin({
      habitId: "h1",
      date: "2026-07-01",
      today: "2026-07-04",
    });

    expect(result).toEqual({ checked: false });
    expect(db.habitCheckin.delete).toHaveBeenCalledWith({ where: { id: "c1" } });
  });
});

describe("list", () => {
  it("computes streaks against the caller-supplied today", async () => {
    db.habit.findMany.mockResolvedValue([
      {
        id: "h1",
        name: "Read",
        ownerId: "u1",
        checkins: [{ date: new Date("2026-07-03T00:00:00.000Z") }, { date: new Date("2026-07-04T00:00:00.000Z") }],
      },
    ]);

    const result = await callerFor("u1").list({ today: "2026-07-04" });

    expect(result[0]).toMatchObject({ currentStreak: 2, bestStreak: 2 });
  });

  it("a stale server clock doesn't affect the streak the caller sees", async () => {
    db.habit.findMany.mockResolvedValue([
      {
        id: "h1",
        name: "Read",
        ownerId: "u1",
        checkins: [{ date: new Date("2026-07-04T00:00:00.000Z") }],
      },
    ]);

    // Caller says "today" is 2026-07-04, regardless of what the server's
    // own clock (whatever timezone it runs in) thinks "now" is.
    const result = await callerFor("u1").list({ today: "2026-07-04" });

    expect(result[0]).toMatchObject({ currentStreak: 1 });
  });

  it("bounds the checkins query to a rolling window instead of full history", async () => {
    db.habit.findMany.mockResolvedValue([]);

    await callerFor("u1").list({ today: "2026-07-04", days: 30 });

    expect(db.habit.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: {
          checkins: {
            where: { date: { gte: new Date("2026-06-04T00:00:00.000Z") } },
            select: { date: true },
          },
        },
      })
    );
  });

  it("defaults the window to 86 days when not specified", async () => {
    db.habit.findMany.mockResolvedValue([]);

    await callerFor("u1").list({ today: "2026-07-04" });

    expect(db.habit.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: {
          checkins: {
            where: { date: { gte: new Date("2026-04-09T00:00:00.000Z") } },
            select: { date: true },
          },
        },
      })
    );
  });

  it("rejects a window larger than 86 days", async () => {
    await expect(callerFor("u1").list({ today: "2026-07-04", days: 200 })).rejects.toThrow();
    expect(db.habit.findMany).not.toHaveBeenCalled();
  });
});

describe("taskTag", () => {
  it("is stored lowercased without '#', and an empty string clears it", async () => {
    const create = db.habit.create.mockResolvedValue({ id: "h1" });

    await callerFor("u1").create({ name: "Run", taskTag: " #Running " });
    expect(create).toHaveBeenCalledWith({ data: expect.objectContaining({ taskTag: "running" }) });

    await callerFor("u1").create({ name: "Run", taskTag: "" });
    expect(create).toHaveBeenLastCalledWith({ data: expect.objectContaining({ taskTag: null }) });
  });

  it("rejects a tag with spaces or punctuation", async () => {
    await expect(callerFor("u1").create({ name: "Run", taskTag: "two words" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });
});
