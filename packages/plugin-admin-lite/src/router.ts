import { router, withPermission } from "@repo/trpc";
import { db, BCRYPT_COST } from "@repo/db";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { hash } from "bcryptjs";

const usersRouter = router({
  list: withPermission("admin.access").query(async () => {
    return db.user.findMany({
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
    });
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
        _count: { select: { users: true } },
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
        include: { _count: { select: { users: true } } },
      });
      if (!role) throw new TRPCError({ code: "NOT_FOUND" });
      if (role._count.users > 0)
        throw new TRPCError({ code: "CONFLICT", message: "Role has users assigned" });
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

export const adminRouter = router({
  users: usersRouter,
  roles: rolesRouter,
  permissions: permissionsRouter,
});

export type AdminRouter = typeof adminRouter;
