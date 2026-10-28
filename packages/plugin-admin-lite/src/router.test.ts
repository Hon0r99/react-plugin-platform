import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { createAdminRouter } from "./router";

const { db } = vi.hoisted(() => ({
  db: {
    user: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
    role: {
      findUnique: vi.fn(),
      count: vi.fn(),
      delete: vi.fn(),
    },
    pluginInstallation: {
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
  },
}));

vi.mock("@repo/db", () => ({ db }));

const catalog = [
  { id: "admin-lite", name: "Admin", version: "1.0.0", alwaysEnabled: true },
  { id: "tasks", name: "Tasks", version: "1.0.0", alwaysEnabled: false },
];
const adminRouter = createAdminRouter(catalog);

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

describe("plugins.list", () => {
  it("lists every catalog plugin, defaulting to enabled for everyone without a row", async () => {
    db.pluginInstallation.findMany.mockResolvedValue([]);

    const result = await callerFor("u1", ["admin.access"]).plugins.list();

    expect(result).toEqual([
      { ...catalog[0], enabled: true, roles: [] },
      { ...catalog[1], enabled: true, roles: [] },
    ]);
  });

  it("merges stored rows, but ignores a row for an alwaysEnabled plugin", async () => {
    db.pluginInstallation.findMany.mockResolvedValue([
      { pluginId: "admin-lite", enabled: false, roles: [] },
      { pluginId: "tasks", enabled: true, roles: [{ id: "r1", name: "beta" }] },
    ]);

    const result = await callerFor("u1", ["admin.access"]).plugins.list();

    expect(result[0]!.enabled).toBe(true);
    expect(result[1]).toMatchObject({ enabled: true, roles: [{ id: "r1", name: "beta" }] });
  });
});

describe("plugins.update", () => {
  const manager = () => callerFor("u1", ["admin.plugins.manage"]);

  it("requires admin.plugins.manage", async () => {
    const err = await callerFor("u1", ["admin.access"])
      .plugins.update({ pluginId: "tasks", enabled: false, roleIds: [] })
      .catch((e: TRPCError) => e);
    expect((err as TRPCError).code).toBe("FORBIDDEN");
    expect(db.pluginInstallation.upsert).not.toHaveBeenCalled();
  });

  it("rejects a plugin id that isn't in the catalog", async () => {
    const err = await manager()
      .plugins.update({ pluginId: "nope", enabled: false, roleIds: [] })
      .catch((e: TRPCError) => e);
    expect((err as TRPCError).code).toBe("NOT_FOUND");
  });

  it("refuses to disable an alwaysEnabled plugin", async () => {
    const err = await manager()
      .plugins.update({ pluginId: "admin-lite", enabled: false, roleIds: [] })
      .catch((e: TRPCError) => e);
    expect((err as TRPCError).code).toBe("BAD_REQUEST");
    expect(db.pluginInstallation.upsert).not.toHaveBeenCalled();
  });

  it("rejects unknown role ids", async () => {
    db.role.count.mockResolvedValue(1);
    const err = await manager()
      .plugins.update({ pluginId: "tasks", enabled: true, roleIds: ["r1", "ghost"] })
      .catch((e: TRPCError) => e);
    expect((err as TRPCError).code).toBe("BAD_REQUEST");
  });

  it("upserts the row, replacing the role list", async () => {
    db.role.count.mockResolvedValue(1);
    await manager().plugins.update({ pluginId: "tasks", enabled: true, roleIds: ["r1", "r1"] });
    expect(db.pluginInstallation.upsert).toHaveBeenCalledWith({
      where: { pluginId: "tasks" },
      create: { pluginId: "tasks", enabled: true, roles: { connect: [{ id: "r1" }] } },
      update: { enabled: true, roles: { set: [{ id: "r1" }] } },
    });
  });
});

describe("roles.delete", () => {
  it("refuses to delete a role that restricts a plugin", async () => {
    db.role.findUnique.mockResolvedValue({
      id: "r1",
      _count: { users: 0, pluginInstallations: 1 },
    });
    const err = await callerFor("u1", ["admin.roles.manage"])
      .roles.delete({ id: "r1" })
      .catch((e: TRPCError) => e);
    expect((err as TRPCError).code).toBe("CONFLICT");
    expect(db.role.delete).not.toHaveBeenCalled();
  });
});
