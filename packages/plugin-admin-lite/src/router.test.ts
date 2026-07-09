import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { adminRouter } from "./router";

const { db } = vi.hoisted(() => ({
  db: {
    user: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  },
}));

vi.mock("@repo/db", () => ({ db }));

function callerFor(userId: string, permissions: string[] = []) {
  return adminRouter.createCaller({
    session: { userId, roles: [], permissions },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("users.list", () => {
  it("rejects a caller without admin.access", async () => {
    const err = await callerFor("u1", [])
      .users.list()
      .catch((e: TRPCError) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("FORBIDDEN");
    expect(db.user.findMany).not.toHaveBeenCalled();
  });

  it("defaults to page 1 with a 20-row page size", async () => {
    db.user.findMany.mockResolvedValue([]);
    db.user.count.mockResolvedValue(0);

    const result = await callerFor("u1", ["admin.access"]).users.list();

    expect(db.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 20 })
    );
    expect(result).toEqual({ items: [], totalCount: 0, page: 1, pageSize: 20 });
  });

  it("paginates by offsetting skip/take from the given page", async () => {
    db.user.findMany.mockResolvedValue([]);
    db.user.count.mockResolvedValue(45);

    const result = await callerFor("u1", ["admin.access"]).users.list({ page: 3 });

    expect(db.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 40, take: 20 })
    );
    expect(result.totalCount).toBe(45);
  });

  it("returns an empty page (not an error) past the end of the results", async () => {
    db.user.findMany.mockResolvedValue([]);
    db.user.count.mockResolvedValue(3);

    const result = await callerFor("u1", ["admin.access"]).users.list({ page: 2 });

    expect(result.items).toEqual([]);
    expect(result.totalCount).toBe(3);
  });
});
