import type { AnyRouter } from "@trpc/server";
import { adminRouter } from "@repo/plugin-admin-lite/router";

export const pluginRouters: Record<string, AnyRouter> = {
  "admin-lite": adminRouter,
};
