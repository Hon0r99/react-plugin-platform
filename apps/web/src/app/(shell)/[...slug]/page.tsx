import { notFound, redirect } from "next/navigation";
import { hasPermissions } from "@repo/core-rbac";
import { resolveRoute } from "@/core/plugins/resolve";
import { Forbidden } from "@/core/rbac/Forbidden";
import { getSession } from "@/core/auth/getSession";
import { PluginRouteErrorBoundary } from "@/core/shell/PluginRouteErrorBoundary";

export default async function PluginPage({
                                           params,
                                         }: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  const pathname = "/" + (slug?.join("/") ?? "");

  const resolved = resolveRoute(pathname);
  if (!resolved) return notFound();
  const { route, params: routeParams } = resolved;

  const session = await getSession();
  if (!session) redirect("/login");

  const allowed = hasPermissions(session.permissions, route.requiredPermissions);
  if (!allowed) return <Forbidden />;

  const Page = route.component;
  return (
    <PluginRouteErrorBoundary routePath={route.path}>
      <Page params={routeParams} />
    </PluginRouteErrorBoundary>
  );
}
