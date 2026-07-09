import { beforeEach, describe, expect, it, vi } from "vitest";
import { journalRouter } from "./router";

const { db } = vi.hoisted(() => ({
  db: {
    journalEntry: {
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
  },
}));

vi.mock("@repo/db", () => ({ db }));

function callerFor(userId: string) {
  return journalRouter.createCaller({
    session: { userId, roles: [], permissions: [] },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("list", () => {
  it("only queries entries scoped to the caller, defaulting to page 1", async () => {
    db.journalEntry.findMany.mockResolvedValue([]);
    db.journalEntry.count.mockResolvedValue(0);

    const result = await callerFor("u1").list();

    expect(db.journalEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ownerId: "u1" }, skip: 0, take: 20 })
    );
    expect(result).toEqual({ items: [], totalCount: 0, page: 1, pageSize: 20 });
  });

  it("paginates by offsetting skip/take from the given page", async () => {
    db.journalEntry.findMany.mockResolvedValue([]);
    db.journalEntry.count.mockResolvedValue(45);

    const result = await callerFor("u1").list({ page: 3 });

    expect(db.journalEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 40, take: 20 })
    );
    expect(result.totalCount).toBe(45);
  });
});

describe("byDate", () => {
  it("rejects a malformed date key", async () => {
    await expect(callerFor("u1").byDate({ date: "not-a-date" })).rejects.toThrow();
    expect(db.journalEntry.findUnique).not.toHaveBeenCalled();
  });

  it("returns null for a date with no entry, not an error", async () => {
    db.journalEntry.findUnique.mockResolvedValue(null);

    const result = await callerFor("u1").byDate({ date: "2026-07-04" });

    expect(result).toBeNull();
    expect(db.journalEntry.findUnique).toHaveBeenCalledWith({
      where: { ownerId_date: { ownerId: "u1", date: "2026-07-04" } },
    });
  });
});

describe("save", () => {
  it("upserts scoped to the caller and the given date", async () => {
    db.journalEntry.upsert.mockResolvedValue({ id: "e1" });

    await callerFor("u1").save({ date: "2026-07-04", body: "Hello" });

    expect(db.journalEntry.upsert).toHaveBeenCalledWith({
      where: { ownerId_date: { ownerId: "u1", date: "2026-07-04" } },
      create: { ownerId: "u1", date: "2026-07-04", body: "Hello" },
      update: { body: "Hello" },
    });
  });
});

describe("delete", () => {
  it("is a no-op (not an error) for a date with no entry", async () => {
    db.journalEntry.deleteMany.mockResolvedValue({ count: 0 });

    await expect(callerFor("u1").delete({ date: "2026-07-04" })).resolves.toEqual({
      success: true,
    });
  });

  it("only deletes entries scoped to the caller", async () => {
    db.journalEntry.deleteMany.mockResolvedValue({ count: 1 });

    await callerFor("u1").delete({ date: "2026-07-04" });

    expect(db.journalEntry.deleteMany).toHaveBeenCalledWith({
      where: { ownerId: "u1", date: "2026-07-04" },
    });
  });
});
