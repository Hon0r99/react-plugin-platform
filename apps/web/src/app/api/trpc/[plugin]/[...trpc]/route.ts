import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { pluginTrpcUrl } from "@repo/plugin-contract";
import { createContext } from "@/server/context";
import { pluginRouters } from "@/server/routers";

/**
 * One route for every plugin's tRPC API (ADR-003). `/api/trpc/<id>/<proc>`
 * is dispatched to the router registered under `<id>` in server/routers.ts;
 * an unknown id is a plain 404 instead of a missing-file 404.
 */
async function handler(
  req: Request,
  { params }: { params: Promise<{ plugin: string; trpc: string[] }> }
) {
  const { plugin } = await params;
  const router = pluginRouters.get(plugin);
  if (!router) {
    return Response.json({ error: `Unknown plugin "${plugin}"` }, { status: 404 });
  }

  return fetchRequestHandler({
    endpoint: pluginTrpcUrl(plugin),
    req,
    router,
    createContext,
  });
}

export { handler as GET, handler as POST };
