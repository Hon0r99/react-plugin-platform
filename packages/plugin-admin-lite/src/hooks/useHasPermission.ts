"use client";

import { useSession } from "next-auth/react";
import { hasPermissions } from "@repo/core-rbac";
import type { Permission } from "@repo/core-rbac";

export function useHasPermission(required: Permission | Permission[]): boolean {
  const { data: session } = useSession();
  const requiredList = Array.isArray(required) ? required : [required];
  return hasPermissions(session?.permissions, requiredList);
}
