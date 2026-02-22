import { prisma } from "../src/client";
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

  await prisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId: adminRole.id, permissionId: pAdminAccess.id } },
    update: {},
    create: { roleId: adminRole.id, permissionId: pAdminAccess.id },
  });

  const adminEmail = "admin@example.com";
  const viewerEmail = "viewer@example.com";

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      name: "Admin",
      passwordHash: await hash("admin", 10),
    },
  });

  const viewer = await prisma.user.upsert({
    where: { email: viewerEmail },
    update: {},
    create: {
      email: viewerEmail,
      name: "Viewer",
      passwordHash: await hash("viewer", 10),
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