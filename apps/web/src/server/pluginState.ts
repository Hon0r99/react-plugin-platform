import { cache } from "react";
import { isPluginEnabledFor, loadInstallations } from "@repo/core-plugins";
import type { PluginManifest } from "@repo/plugin-contract";
import { plugins } from "@/core/plugins/registry";

/**
 * Server-only. The `PluginInstallation` rows, read at most once per request
 * however many server components ask (layout, page, dashboard).
 */
const getInstallations = cache(loadInstallations);

/** Whether `plugin` is enabled for a user holding `roles` (ROADMAP E3, ADR-004). */
export async function isEnabledFor(
  plugin: PluginManifest,
  roles: readonly string[] | undefined
): Promise<boolean> {
  return isPluginEnabledFor(plugin, await getInstallations(), roles);
}

/** The registered plugins that are enabled for a user holding `roles`. */
export async function getEnabledPlugins(
  roles: readonly string[] | undefined
): Promise<PluginManifest[]> {
  const installations = await getInstallations();
  return plugins.filter(p => isPluginEnabledFor(p, installations, roles));
}
