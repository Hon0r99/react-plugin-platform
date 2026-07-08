import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { tasksRouter } from "./router";

// vi.mock factories can only reference vi.hoisted() bindings, since the
// mock call itself is hoisted above this file's imports.
const { db } = vi.hoisted(() => ({
  db: {
    task: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

vi.mock("@repo/db", () => ({ db }));

function callerFor(userId: string) {
  return tasksRouter.createCaller({
    session: { userId, roles: [], permissions: [] },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("ownership convention", () => {
  it.each(["update", "setStatus", "delete"] as const)(
    "%s throws NOT_FOUND (not FORBIDDEN) for a task owned by another user",
    async operation => {
      db.task.findUnique.mockResolvedValue({ id: "t1", ownerId: "someone-else" });

      const call =
        operation === "update"
          ? callerFor("u1").update({ id: "t1", title: "x" })
          : operation === "setStatus"
            ? callerFor("u1").setStatus({ id: "t1", status: "DONE" })
            : callerFor("u1").delete({ id: "t1" });

      await expect(call).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect(db.task.update).not.toHaveBeenCalled();
      expect(db.task.delete).not.toHaveBeenCalled();
    }
  );

  it("throws NOT_FOUND for a task that doesn't exist, identically to a foreign one", async () => {
    db.task.findUnique.mockResolvedValue(null);

    const err = await callerFor("u1")
      .delete({ id: "missing" })
      .catch((e: TRPCError) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("NOT_FOUND");
  });

  it("allows the owner to update, change status, and delete their own task", async () => {
    db.task.findUnique.mockResolvedValue({ id: "t1", ownerId: "u1" });
    db.task.update.mockResolvedValue({ id: "t1" });
    db.task.delete.mockResolvedValue({ id: "t1" });

    await callerFor("u1").setStatus({ id: "t1", status: "DONE" });
    expect(db.task.update).toHaveBeenCalledWith({
      where: { id: "t1" },
      data: { status: "DONE" },
    });

    await callerFor("u1").delete({ id: "t1" });
    expect(db.task.delete).toHaveBeenCalledWith({ where: { id: "t1" } });
  });
});

describe("list", () => {
  it("only queries tasks scoped to the caller", async () => {
    db.task.findMany.mockResolvedValue([]);

    await callerFor("u1").list();

    expect(db.task.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ownerId: "u1" } })
    );
  });
});

describe("create", () => {
  it("attaches the caller as the owner regardless of input", async () => {
    db.task.create.mockResolvedValue({ id: "t1" });

    await callerFor("u1").create({ title: "Write tests" });

    expect(db.task.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ title: "Write tests", ownerId: "u1" }),
    });
  });
});
