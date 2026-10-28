import { cache } from "react";
import { isPluginEnabledFor, loadInstallations } from "@repo/core-plugins";
import type { PluginManifest } from "@repo/plugin-contract";
import { plugins } from "@/core/plugins/registry";

/**
 * Server-only. The `PluginInstallation` rows, read at most once per request
 * however many server components ask (layout, page, dashboard).
 */
const getInstallations = cache(loadInstallations);

/** The registered plugins that are enabled for a user holding `roles`. */
export async function getEnabledPlugins(
  roles: readonly string[] | undefined
): Promise<PluginManifest[]> {
  const installations = await getInstallations();
  return plugins.filter(p => isPluginEnabledFor(p, installations, roles));
}
