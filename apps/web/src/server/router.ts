import { router } from "@repo/trpc";
import { pluginRouters } from "./plugins";

export const appRouter = router(pluginRouters);

export type AppRouter = typeof appRouter;
