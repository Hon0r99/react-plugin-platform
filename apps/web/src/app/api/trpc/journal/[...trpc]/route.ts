import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { journalRouter } from "@repo/plugin-journal/router";
import { createContext } from "@/server/context";

const handler = (req: Request) =>
  fetchRequestHandler({
    endpoint: "/api/trpc/journal",
    req,
    router: journalRouter,
    createContext,
  });

export { handler as GET, handler as POST };
