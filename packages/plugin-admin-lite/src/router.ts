import { router, withPermission } from "@repo/trpc";
import { db, BCRYPT_COST } from "@repo/db";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { hash } from "bcryptjs";
import type { PluginCatalogEntry } from "@repo/plugin-contract";

// Offset pagination (ROADMAP.md P17 — `users.list` was an unbounded
// `findMany`). `page` is 1-indexed; the whole input is optional so
// existing no-arg callers still default to page 1.
const PAGE_SIZE = 20;
const listUsersInputSchema = z
  .object({ page: z.number().int().min(1).default(1) })
  .default({ page: 1 });

const usersRouter = router({
  list: withPermission("admin.access")
    .input(listUsersInputSchema)
    .query(async ({ input }) => {
      const [items, totalCount] = await Promise.all([
        db.user.findMany({
          select: {
            id: true,
            name: true,
            email: true,
            createdAt: true,
            roles: {
              select: {
                role: {
                  select: { id: true, name: true },
                },
              },
            },
          },
          orderBy: { createdAt: "desc" },
          skip: (input.page - 1) * PAGE_SIZE,
          take: PAGE_SIZE,
        }),
        db.user.count(),
      ]);
      return { items, totalCount, page: input.page, pageSize: PAGE_SIZE };
    }),

  get: withPermission("admin.access")
    .input(z.object({ id: z.string() }))
    .query(async ({ input }) => {
      const user = await db.user.findUnique({
        where: { id: input.id },
        select: {
          id: true,
          name: true,
          email: true,
          createdAt: true,
          updatedAt: true,
          roles: {
            select: {
              role: {
                select: { id: true, name: true, description: true },
              },
            },
          },
        },
      });
      if (!user) throw new TRPCError({ code: "NOT_FOUND" });
      return user;
    }),

  create: withPermission("admin.users.manage")
    .input(
      z.object({
        name: z.string().min(1),
        email: z.string().email(),
        password: z.string().min(8),
        roleIds: z.array(z.string()).default([]),
      })
    )
    .mutation(async ({ input }) => {
      const existing = await db.user.findUnique({ where: { email: input.email } });
      if (existing) throw new TRPCError({ code: "CONFLICT", message: "Email already in use" });

      const passwordHash = await hash(input.password, BCRYPT_COST);
      return db.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
          roles: { create: input.roleIds.map(roleId => ({ roleId })) },
        },
      });
    }),

  assignRole: withPermission("admin.users.manage")
    .input(z.object({ userId: z.string(), roleId: z.string() }))
    .mutation(async ({ input }) => {
      return db.userRole.upsert({
        where: { userId_roleId: { userId: input.userId, roleId: input.roleId } },
        create: { userId: input.userId, roleId: input.roleId },
        update: {},
      });
    }),

  removeRole: withPermission("admin.users.manage")
    .input(z.object({ userId: z.string(), roleId: z.string() }))
    .mutation(async ({ input, ctx }) => {
      if (input.userId === ctx.session.userId) {
        const role = await db.role.findUnique({ where: { id: input.roleId } });
        if (role?.name === "admin") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Cannot remove own admin role" });
        }
      }
      return db.userRole.delete({
        where: { userId_roleId: { userId: input.userId, roleId: input.roleId } },
      });
    }),

  resetPassword: withPermission("admin.users.manage")
    .input(z.object({ userId: z.string(), newPassword: z.string().min(8) }))
    .mutation(async ({ input }) => {
      const passwordHash = await hash(input.newPassword, BCRYPT_COST);
      await db.user.update({
        where: { id: input.userId },
        data: { passwordHash },
      });
      return { success: true };
    }),
});

const rolesRouter = router({
  list: withPermission("admin.access").query(async () => {
    return db.role.findMany({
      include: {
        permissions: {
          select: {
            permission: { select: { id: true, key: true, description: true } },
          },
        },
        _count: { select: { users: true, pluginInstallations: true } },
      },
    });
  }),

  create: withPermission("admin.roles.manage")
    .input(z.object({ name: z.string().min(1), description: z.string().optional() }))
    .mutation(async ({ input }) => {
      return db.role.create({ data: input });
    }),

  update: withPermission("admin.roles.manage")
    .input(z.object({ id: z.string(), name: z.string().min(1), description: z.string().optional() }))
    .mutation(async ({ input: { id, ...data } }) => {
      return db.role.update({ where: { id }, data });
    }),

  delete: withPermission("admin.roles.manage")
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input }) => {
      const role = await db.role.findUnique({
        where: { id: input.id },
        include: { _count: { select: { users: true, pluginInstallations: true } } },
      });
      if (!role) throw new TRPCError({ code: "NOT_FOUND" });
      if (role._count.users > 0)
        throw new TRPCError({ code: "CONFLICT", message: "Role has users assigned" });
      // Deleting the last role a plugin is restricted to would silently
      // open that plugin to everyone (empty list = all users).
      if (role._count.pluginInstallations > 0)
        throw new TRPCError({
          code: "CONFLICT",
          message: "Role restricts access to a plugin -- remove it in the Plugins tab first",
        });
      return db.role.delete({ where: { id: input.id } });
    }),

  assignPermission: withPermission("admin.roles.manage")
    .input(z.object({ roleId: z.string(), permissionId: z.string() }))
    .mutation(async ({ input }) => {
      return db.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: input.roleId, permissionId: input.permissionId } },
        create: input,
        update: {},
      });
    }),

  removePermission: withPermission("admin.roles.manage")
    .input(z.object({ roleId: z.string(), permissionId: z.string() }))
    .mutation(async ({ input }) => {
      return db.rolePermission.delete({
        where: { roleId_permissionId: { roleId: input.roleId, permissionId: input.permissionId } },
      });
    }),
});

const permissionsRouter = router({
  list: withPermission("admin.access").query(async () => {
    return db.permission.findMany({
      include: {
        _count: { select: { roles: true } },
      },
      orderBy: { key: "asc" },
    });
  }),

  create: withPermission("admin.permissions.manage")
    .input(z.object({ key: z.string().min(1), description: z.string().optional() }))
    .mutation(async ({ input }) => {
      return db.permission.create({ data: input });
    }),

  update: withPermission("admin.permissions.manage")
    .input(z.object({ id: z.string(), key: z.string().min(1), description: z.string().optional() }))
    .mutation(async ({ input: { id, ...data } }) => {
      return db.permission.update({ where: { id }, data });
    }),

  delete: withPermission("admin.permissions.manage")
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input }) => {
      return db.permission.delete({ where: { id: input.id } });
    }),
});

// ---------- Plugins (ROADMAP E3) ----------
// admin-lite can't import the host's plugin registry (a plugin never
// depends on apps/web), so the host passes the catalog in -- see
// createAdminRouter below and apps/web/src/server/routers.ts.

function createPluginsRouter(catalog: readonly PluginCatalogEntry[]) {
  return router({
    list: withPermission("admin.access").query(async () => {
      const rows = await db.pluginInstallation.findMany({
        select: {
          pluginId: true,
          enabled: true,
          roles: { select: { id: true, name: true }, orderBy: { name: "asc" } },
        },
      });
      const byId = new Map(rows.map(row => [row.pluginId, row]));
      return catalog.map(entry => {
        const row = entry.alwaysEnabled ? undefined : byId.get(entry.id);
        return { ...entry, enabled: row?.enabled ?? true, roles: row?.roles ?? [] };
      });
    }),

    update: withPermission("admin.plugins.manage")
      .input(
        z.object({
          pluginId: z.string(),
          enabled: z.boolean(),
          // Empty = every user.
          roleIds: z.array(z.string()).max(100),
        })
      )
      .mutation(async ({ input }) => {
        const entry = catalog.find(e => e.id === input.pluginId);
        if (!entry) throw new TRPCError({ code: "NOT_FOUND", message: "Unknown plugin" });
        if (entry.alwaysEnabled) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `${entry.name} is always enabled and can't be switched off or restricted`,
          });
        }

        const roleIds = [...new Set(input.roleIds)];
        if (roleIds.length > 0) {
          const found = await db.role.count({ where: { id: { in: roleIds } } });
          if (found !== roleIds.length) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown role" });
          }
        }
        const roles = roleIds.map(id => ({ id }));
        await db.pluginInstallation.upsert({
          where: { pluginId: entry.id },
          create: { pluginId: entry.id, enabled: input.enabled, roles: { connect: roles } },
          update: { enabled: input.enabled, roles: { set: roles } },
        });
        return { success: true };
      }),
  });
}

/**
 * The host builds this once with its plugin catalog
 * (`plugins.map(toCatalogEntry)`), so the Plugins tab can list and toggle
 * plugins admin-lite itself knows nothing about.
 */
export function createAdminRouter(catalog: readonly PluginCatalogEntry[]) {
  return router({
    users: usersRouter,
    roles: rolesRouter,
    permissions: permissionsRouter,
    plugins: createPluginsRouter(catalog),
  });
}

export type AdminRouter = ReturnType<typeof createAdminRouter>;
