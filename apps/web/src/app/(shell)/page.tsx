import { hasPermissions } from "@repo/core-rbac";
import { plugins } from "@/core/plugins/registry";
import { getSession } from "@/core/auth/getSession";

export default async function Dashboard() {
  const session = await getSession();
  const granted = (session as any)?.permissions;

  const widgets = plugins
    .flatMap(p => p.widgets ?? [])
    .filter(w => hasPermissions(granted, w.requiredPermissions))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <div className="flex flex-col gap-4 p-6">
      <h1 className="text-xl font-semibold">Dashboard</h1>
      {widgets.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Nothing to show yet — plugins can contribute a widget here via
          `PluginManifest.widgets`.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {widgets.map(w => (
            <w.component key={w.id} />
          ))}
        </div>
      )}
    </div>
  );
}
