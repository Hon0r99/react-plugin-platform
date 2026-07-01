import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { tasksRouter } from "@repo/plugin-tasks/router";
import { createContext } from "@/server/context";

const handler = (req: Request) =>
  fetchRequestHandler({
    endpoint: "/api/trpc/tasks",
    req,
    router: tasksRouter,
    createContext,
  });

export { handler as GET, handler as POST };
