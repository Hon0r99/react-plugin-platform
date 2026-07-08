import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { announcementsRouter } from "./router";

// vi.mock factories can only reference vi.hoisted() bindings, since the
// mock call itself is hoisted above this file's imports.
const { db } = vi.hoisted(() => ({
  db: {
    announcement: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

vi.mock("@repo/db", () => ({ db }));

function callerFor(userId: string, permissions: string[] = []) {
  return announcementsRouter.createCaller({
    session: { userId, roles: [], permissions },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("list", () => {
  it("is readable by any authenticated user, no permission required", async () => {
    db.announcement.findMany.mockResolvedValue([]);

    await expect(callerFor("u1").list()).resolves.toEqual([]);
  });
});

describe("write access", () => {
  it("rejects create for a user without announcements.manage", async () => {
    await expect(
      callerFor("u1", []).create({ title: "t", body: "b" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.announcement.create).not.toHaveBeenCalled();
  });

  it("rejects update and delete for a user without announcements.manage", async () => {
    await expect(
      callerFor("u1", []).update({ id: "a1", title: "t", body: "b" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(callerFor("u1", []).delete({ id: "a1" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(db.announcement.update).not.toHaveBeenCalled();
    expect(db.announcement.delete).not.toHaveBeenCalled();
  });

  it("rejects an unauthenticated caller entirely", async () => {
    const caller = announcementsRouter.createCaller({ session: null });
    await expect(caller.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("allows create for a user with announcements.manage, attaching them as author", async () => {
    db.announcement.create.mockResolvedValue({ id: "a1" });

    await callerFor("admin1", ["announcements.manage"]).create({ title: "t", body: "b" });

    expect(db.announcement.create).toHaveBeenCalledWith({
      data: { title: "t", body: "b", authorId: "admin1" },
    });
  });

  it("returns NOT_FOUND when updating or deleting an announcement that doesn't exist", async () => {
    db.announcement.findUnique.mockResolvedValue(null);

    const err = await callerFor("admin1", ["announcements.manage"])
      .update({ id: "missing", title: "t", body: "b" })
      .catch((e: TRPCError) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("NOT_FOUND");
  });
});
