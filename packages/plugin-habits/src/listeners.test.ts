import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createEventBus, defineEvent } from "@repo/trpc";
import { habitsListeners } from "./listeners";

const { db } = vi.hoisted(() => ({
  db: {
    habit: { findMany: vi.fn() },
    habitCheckin: { createMany: vi.fn() },
  },
}));

vi.mock("@repo/db", () => ({ db }));

// What plugin-tasks really sends (a superset of what habits declares).
const taskCompleted = defineEvent(
  "tasks.task.completed",
  1,
  z.object({ taskId: z.string(), title: z.string(), tags: z.array(z.string()), completedOn: z.string() })
);

function emitAs(userId: string | null, payload: z.input<typeof taskCompleted.schema>) {
  const bus = createEventBus([{ pluginId: "habits", listeners: habitsListeners }], {
    logger: { error: vi.fn(), warn: vi.fn() },
  });
  return bus
    .emitterFor({
      pluginId: "tasks",
      session: userId ? { userId, roles: [], permissions: [] } : null,
      isEnabled: () => true,
    })
    .emit(taskCompleted, payload);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("checkInTaggedHabits", () => {
  it("checks in the caller's habits whose taskTag is among the task's tags, on completedOn", async () => {
    db.habit.findMany.mockResolvedValue([{ id: "h1" }, { id: "h2" }]);

    await emitAs("u1", { taskId: "t1", title: "Run #running", tags: ["running"], completedOn: "2026-10-28" });

    expect(db.habit.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ownerId: "u1", taskTag: { in: ["running"] } } })
    );
    expect(db.habitCheckin.createMany).toHaveBeenCalledWith({
      data: [
        { habitId: "h1", date: new Date("2026-10-28T00:00:00.000Z") },
        { habitId: "h2", date: new Date("2026-10-28T00:00:00.000Z") },
      ],
      skipDuplicates: true,
    });
  });

  it("does nothing for an untagged task, a tag no habit uses, or no session", async () => {
    db.habit.findMany.mockResolvedValue([]);

    await emitAs("u1", { taskId: "t1", title: "x", tags: [], completedOn: "2026-10-28" });
    await emitAs("u1", { taskId: "t1", title: "x #nope", tags: ["nope"], completedOn: "2026-10-28" });
    await emitAs(null, { taskId: "t1", title: "x #a", tags: ["a"], completedOn: "2026-10-28" });

    expect(db.habit.findMany).toHaveBeenCalledTimes(1);
    expect(db.habitCheckin.createMany).not.toHaveBeenCalled();
  });

  it("a database error stays inside the listener", async () => {
    db.habit.findMany.mockRejectedValue(new Error("db down"));

    await expect(
      emitAs("u1", { taskId: "t1", title: "x #a", tags: ["a"], completedOn: "2026-10-28" })
    ).resolves.toBeUndefined();
  });
});
