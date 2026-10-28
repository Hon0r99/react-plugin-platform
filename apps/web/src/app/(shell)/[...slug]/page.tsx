import { notFound, redirect } from "next/navigation";
import { hasPermissions } from "@repo/core-rbac";
import { resolveRoute } from "@/core/plugins/resolve";
import { Forbidden } from "@/core/rbac/Forbidden";
import { getSession } from "@/core/auth/getSession";
import { PluginRouteErrorBoundary } from "@/core/shell/PluginRouteErrorBoundary";
import { PluginDisabled } from "@/core/shell/PluginDisabled";
import { getEnabledPlugins } from "@/server/pluginState";
import { slotContentsFor } from "@/core/plugins/slots";
import { SlotProvider, type SlotContents } from "@repo/plugin-contract/slots";

export default async function PluginPage({
                                           params,
                                         }: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  const pathname = "/" + (slug?.join("/") ?? "");

  const resolved = resolveRoute(pathname);
  if (!resolved) return notFound();
  const { plugin, route, params: routeParams } = resolved;

  const session = await getSession();
  if (!session) redirect("/login");

  // Checked before permissions: the plugin being off is the more useful
  // thing to tell the user, and doesn't depend on what they'd be granted.
  const enabledPlugins = await getEnabledPlugins(session.roles);
  if (!enabledPlugins.includes(plugin)) return <PluginDisabled name={plugin.name} />;

  const allowed = hasPermissions(session.permissions, route.requiredPermissions);
  if (!allowed) return <Forbidden />;

  // Slots (ADR-005): rendered here, on the server, so the page gets plain
  // elements and never has to know which plugins are installed.
  const slots: SlotContents = {};
  for (const [slotId, items] of Object.entries(
    slotContentsFor(plugin, enabledPlugins, session.permissions)
  )) {
    slots[slotId] = items.map(({ id, contribution: { component: Contribution } }) => ({
      id,
      node: <Contribution />,
    }));
  }

  const Page = route.component;
  return (
    <PluginRouteErrorBoundary routePath={route.path}>
      <SlotProvider slots={slots}>
        <Page params={routeParams} />
      </SlotProvider>
    </PluginRouteErrorBoundary>
  );
}
