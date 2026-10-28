import type { PluginManifest, PluginSettingsSchema } from "@repo/plugin-contract";
import type { SettingsScope } from "@repo/core-plugins";
import { canUsePlugin } from "@/core/plugins/access";
import { getEnabledPlugins } from "@/server/pluginState";

/** Who may edit the admin-wide defaults (the "global" settings row). */
export const MANAGE_GLOBAL_SETTINGS = "admin.plugins.manage";

export type SessionLike = { userId: string; roles: string[]; permissions: string[] };

export type PluginWithSettings = PluginManifest & { settings: PluginSettingsSchema };

/** Plugins with a settings schema that are enabled for, and usable by, this user. */
export async function settingsPluginsFor(session: SessionLike): Promise<PluginWithSettings[]> {
  return (await getEnabledPlugins(session.roles)).filter(
    (p): p is PluginWithSettings => p.settings !== undefined && canUsePlugin(p, session.permissions)
  );
}

export function canEditScope(session: SessionLike, scope: SettingsScope): boolean {
  return scope === "user" || session.permissions.includes(MANAGE_GLOBAL_SETTINGS);
}
