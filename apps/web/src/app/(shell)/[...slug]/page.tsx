import { notFound, redirect } from "next/navigation";
import { hasPermissions } from "@repo/core-rbac";
import { resolveRoute } from "@/core/plugins/resolve";
import { Forbidden } from "@/core/rbac/Forbidden";
import { getSession } from "@/core/auth/getSession";
import { PluginRouteErrorBoundary } from "@/core/shell/PluginRouteErrorBoundary";
import { PluginDisabled } from "@/core/shell/PluginDisabled";
import { isEnabledFor } from "@/server/pluginState";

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
  if (!(await isEnabledFor(plugin, session.roles))) return <PluginDisabled name={plugin.name} />;

  const allowed = hasPermissions(session.permissions, route.requiredPermissions);
  if (!allowed) return <Forbidden />;

  const Page = route.component;
  return (
    <PluginRouteErrorBoundary routePath={route.path}>
      <Page params={routeParams} />
    </PluginRouteErrorBoundary>
  );
}
