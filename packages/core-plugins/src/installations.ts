import { db } from "@repo/db";
import type { PluginManifest } from "@repo/plugin-contract";

/** A `PluginInstallation` row, with roles resolved to names (what sessions carry). */
export type InstallationState = {
  enabled: boolean;
  /** Empty = every user. Otherwise only users holding one of these roles. */
  roleNames: string[];
};

export type Installations = ReadonlyMap<string, InstallationState>;

/** Every `PluginInstallation` row, keyed by plugin id. One small query. */
export async function loadInstallations(): Promise<Installations> {
  const rows = await db.pluginInstallation.findMany({
    select: { pluginId: true, enabled: true, roles: { select: { name: true } } },
  });
  return new Map(
    rows.map(row => [
      row.pluginId,
      { enabled: row.enabled, roleNames: row.roles.map(r => r.name) },
    ])
  );
}

/**
 * Whether `plugin` is on for a user holding `roles`.
 *
 * - `alwaysEnabled` plugins ignore their row entirely.
 * - No row: enabled for everyone (a freshly registered plugin just works).
 * - `enabled: false`: off for everyone, admins included.
 * - Role list: on only if the user holds at least one of the roles. An
 *   anonymous caller (`roles` undefined) holds none.
 */
export function isPluginEnabledFor(
  plugin: Pick<PluginManifest, "id" | "alwaysEnabled">,
  installations: Installations,
  roles: readonly string[] | undefined
): boolean {
  if (plugin.alwaysEnabled) return true;
  const state = installations.get(plugin.id);
  if (!state) return true;
  if (!state.enabled) return false;
  if (state.roleNames.length === 0) return true;
  return state.roleNames.some(name => roles?.includes(name));
}
