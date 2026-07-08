import { prisma } from "@repo/db";

type UserWithRoles = {
  roles: Array<{
    role: { name: string; permissions: Array<{ permission: { key: string } }> };
  }>;
};

export const rolesInclude = {
  roles: {
    include: {
      role: {
        include: {
          permissions: { include: { permission: true } },
        },
      },
    },
  },
} as const;

export function deriveRolesAndPermissions(user: UserWithRoles) {
  return {
    roles: user.roles.map(ur => ur.role.name),
    permissions: user.roles.flatMap(ur => ur.role.permissions.map(rp => rp.permission.key)),
  };
}

/**
 * Re-reads a user's roles/permissions from the DB. Used by the `jwt`
 * callback on every request (see ROADMAP.md P5) so that a role/permission
 * revoked via admin-lite takes effect immediately instead of only after
 * the user's next login.
 */
export async function loadRolesAndPermissions(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: rolesInclude });
  if (!user) return null;
  return deriveRolesAndPermissions(user);
}
