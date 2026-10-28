import { prisma } from "../src/client";
import { BCRYPT_COST } from "../src/password";
import { hash } from "bcryptjs";

async function main() {
  const pHelloRead = await prisma.permission.upsert({
    where: { key: "hello.read" },
    update: {},
    create: { key: "hello.read", description: "Access Hello plugin" },
  });

  const pAdminAccess = await prisma.permission.upsert({
    where: { key: "admin.access" },
    update: {},
    create: { key: "admin.access", description: "Access Admin plugin" },
  });

  const pUsersManage = await prisma.permission.upsert({
    where: { key: "admin.users.manage" },
    update: {},
    create: { key: "admin.users.manage", description: "Create users, assign roles, reset passwords" },
  });

  const pRolesManage = await prisma.permission.upsert({
    where: { key: "admin.roles.manage" },
    update: {},
    create: { key: "admin.roles.manage", description: "Create/edit/delete roles and their permissions" },
  });

  const pPermissionsManage = await prisma.permission.upsert({
    where: { key: "admin.permissions.manage" },
    update: {},
    create: { key: "admin.permissions.manage", description: "Create/edit/delete permissions" },
  });

  const pPluginsManage = await prisma.permission.upsert({
    where: { key: "admin.plugins.manage" },
    update: {},
    create: {
      key: "admin.plugins.manage",
      description: "Enable/disable plugins, restrict them to roles, edit default plugin settings",
    },
  });

  const pAnnouncementsManage = await prisma.permission.upsert({
    where: { key: "announcements.manage" },
    update: {},
    create: { key: "announcements.manage", description: "Post, edit, and delete announcements" },
  });

  const viewerRole = await prisma.role.upsert({
    where: { name: "viewer" },
    update: {},
    create: { name: "viewer" },
  });

  const adminRole = await prisma.role.upsert({
    where: { name: "admin" },
    update: {},
    create: { name: "admin" },
  });

  await prisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId: viewerRole.id, permissionId: pHelloRead.id } },
    update: {},
    create: { roleId: viewerRole.id, permissionId: pHelloRead.id },
  });

  await prisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId: adminRole.id, permissionId: pHelloRead.id } },
    update: {},
    create: { roleId: adminRole.id, permissionId: pHelloRead.id },
  });

  for (const permission of [
    pAdminAccess,
    pUsersManage,
    pRolesManage,
    pPermissionsManage,
    pPluginsManage,
    pAnnouncementsManage,
  ]) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: adminRole.id, permissionId: permission.id } },
      update: {},
      create: { roleId: adminRole.id, permissionId: permission.id },
    });
  }

  const adminEmail = "admin@example.com";
  const viewerEmail = "viewer@example.com";

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      name: "Admin",
      passwordHash: await hash("admin", BCRYPT_COST),
    },
  });

  const viewer = await prisma.user.upsert({
    where: { email: viewerEmail },
    update: {},
    create: {
      email: viewerEmail,
      name: "Viewer",
      passwordHash: await hash("viewer", BCRYPT_COST),
    },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: adminRole.id } },
    update: {},
    create: { userId: admin.id, roleId: adminRole.id },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: viewer.id, roleId: viewerRole.id } },
    update: {},
    create: { userId: viewer.id, roleId: viewerRole.id },
  });
}

main().finally(() => prisma.$disconnect());