import { notFound, redirect } from "next/navigation";
import { hasPermissions } from "@repo/core-rbac";
import { resolveRoute } from "@/core/plugins/resolve";
import { Forbidden } from "@/core/rbac/Forbidden";
import { getSession } from "@/core/auth/getSession";

export default async function PluginPage({
                                           params,
                                         }: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  const pathname = "/" + (slug?.join("/") ?? "");

  const route = resolveRoute(pathname);
  if (!route) return notFound();

  const session = await getSession();
  if (!session) redirect("/login");

  const allowed = hasPermissions((session as any).permissions, route.requiredPermissions);
  if (!allowed) return <Forbidden />;

  const Page = route.component;
  return <Page />;
}