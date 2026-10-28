import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { TRPCError } from "@trpc/server";
import { pluginTrpcUrl } from "@repo/plugin-contract";
import { isPluginEnabledFor, loadInstallations } from "@repo/core-plugins";
import { createContext } from "@/server/context";
import { pluginRouters } from "@/server/routers";
import { eventsFor } from "@/server/events";

/**
 * One route for every plugin's tRPC API (ADR-003). `/api/trpc/<id>/<proc>`
 * is dispatched to the router registered under `<id>` in server/routers.ts;
 * an unknown id is a plain 404 instead of a missing-file 404.
 *
 * It's also where a disabled plugin's API is switched off (ADR-004): every
 * call in the batch fails with a regular tRPC FORBIDDEN error, so the
 * plugin's page shows it like any other error.
 *
 * And it's where `ctx.events` is bound to the plugin being called (ADR-005),
 * so a plugin can only emit its own events.
 */
async function handler(
  req: Request,
  { params }: { params: Promise<{ plugin: string; trpc: string[] }> }
) {
  const { plugin: pluginId } = await params;
  const mounted = pluginRouters.get(pluginId);
  if (!mounted) {
    return Response.json({ error: `Unknown plugin "${pluginId}"` }, { status: 404 });
  }

  const [ctx, installations] = await Promise.all([createContext(), loadInstallations()]);
  const enabled = isPluginEnabledFor(mounted.plugin, installations, ctx.session?.roles);

  return fetchRequestHandler({
    endpoint: pluginTrpcUrl(pluginId),
    req,
    router: mounted.router,
    createContext: () => {
      if (!enabled) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: `The ${mounted.plugin.name} plugin is disabled`,
        });
      }
      return { ...ctx, events: eventsFor(pluginId, ctx.session, installations) };
    },
  });
}

export { handler as GET, handler as POST };
