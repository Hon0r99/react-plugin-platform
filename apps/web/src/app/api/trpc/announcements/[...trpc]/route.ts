import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { announcementsRouter } from "@repo/plugin-announcements/router";
import { createContext } from "@/server/context";

const handler = (req: Request) =>
  fetchRequestHandler({
    endpoint: "/api/trpc/announcements",
    req,
    router: announcementsRouter,
    createContext,
  });

export { handler as GET, handler as POST };
