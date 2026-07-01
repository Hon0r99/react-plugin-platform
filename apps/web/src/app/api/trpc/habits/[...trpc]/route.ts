import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { habitsRouter } from "@repo/plugin-habits/router";
import { createContext } from "@/server/context";

const handler = (req: Request) =>
  fetchRequestHandler({
    endpoint: "/api/trpc/habits",
    req,
    router: habitsRouter,
    createContext,
  });

export { handler as GET, handler as POST };
