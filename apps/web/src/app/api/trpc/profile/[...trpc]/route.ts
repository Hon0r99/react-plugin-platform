import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { profileRouter } from "@repo/plugin-profile/router";
import { createContext } from "@/server/context";

const handler = (req: Request) =>
  fetchRequestHandler({
    endpoint: "/api/trpc/profile",
    req,
    router: profileRouter,
    createContext,
  });

export { handler as GET, handler as POST };
