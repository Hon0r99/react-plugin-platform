import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { adminRouter } from "@repo/plugin-admin-lite/router";
import { createContext } from "@/server/context";

const handler = (req: Request) =>
  fetchRequestHandler({
    endpoint: "/api/trpc/admin-lite",
    req,
    router: adminRouter,
    createContext,
  });

export { handler as GET, handler as POST };
