import { hasPermissions } from "@repo/core-rbac";
import type { PluginManifest } from "@repo/plugin-contract";

/**
 * Whether a user with `granted` permissions can open at least one of the
 * plugin's pages. Used to hide settings of plugins the user can't use.
 * Enabled/disabled is a separate check (server/pluginState.ts).
 */
export function canUsePlugin(plugin: PluginManifest, granted: string[] | undefined): boolean {
  if (plugin.routes.length === 0) return true;
  return plugin.routes.some(r => hasPermissions(granted, r.requiredPermissions));
}
