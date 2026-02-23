import { getServerSession } from "next-auth";
import { authOptions } from "@repo/auth";
import type { Context } from "@repo/trpc";

export async function createContext(): Promise<Context> {
  const session = await getServerSession(authOptions);
  return {
    session: session
      ? {
        userId: session.userId,
        roles: session.roles,
        permissions: session.permissions,
      }
      : null,
  };
}