import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { pomodoroRouter } from "@repo/plugin-pomodoro/router";
import { createContext } from "@/server/context";

const handler = (req: Request) =>
  fetchRequestHandler({
    endpoint: "/api/trpc/pomodoro",
    req,
    router: pomodoroRouter,
    createContext,
  });

export { handler as GET, handler as POST };
