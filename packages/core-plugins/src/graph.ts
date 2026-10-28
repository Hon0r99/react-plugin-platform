import semver from "semver";
import type { PluginManifest } from "@repo/plugin-contract";

export type GraphProblems = {
  /** The registry can't work like this: the host refuses to start. */
  errors: string[];
  /** Probably fine, worth a look (e.g. a contribution to a slot nobody declares). */
  warnings: string[];
};

type GraphInput = Pick<PluginManifest, "id" | "version" | "dependsOn" | "slots" | "contributions">;

/**
 * Checks how the registered plugins fit together (ROADMAP E5, ADR-005):
 * `dependsOn` (present, and the version satisfies the semver range), slot
 * declarations (namespaced by the owner's id, no duplicates) and slot
 * contributions. Pure; the host calls it once when the server starts.
 */
export function checkPluginGraph(plugins: readonly GraphInput[]): GraphProblems {
  const errors: string[] = [];
  const warnings: string[] = [];
  const byId = new Map<string, GraphInput>();

  for (const plugin of plugins) {
    if (byId.has(plugin.id)) errors.push(`Two plugins have the id "${plugin.id}"`);
    byId.set(plugin.id, plugin);
    if (!semver.valid(plugin.version)) {
      errors.push(`${plugin.id}: version "${plugin.version}" isn't valid semver`);
    }
  }

  const slotOwners = new Map<string, string>();
  for (const plugin of plugins) {
    for (const [depId, range] of Object.entries(plugin.dependsOn ?? {})) {
      const dep = byId.get(depId);
      if (depId === plugin.id) {
        errors.push(`${plugin.id}: depends on itself`);
      } else if (!semver.validRange(range)) {
        errors.push(`${plugin.id}: dependsOn.${depId} "${range}" isn't a valid semver range`);
      } else if (!dep) {
        errors.push(`${plugin.id} depends on ${depId} ${range}, which isn't registered`);
      } else if (semver.valid(dep.version) && !semver.satisfies(dep.version, range)) {
        errors.push(`${plugin.id} depends on ${depId} ${range}, but ${depId} is ${dep.version}`);
      }
    }

    for (const slot of plugin.slots ?? []) {
      if (!slot.id.startsWith(`${plugin.id}.`)) {
        errors.push(`${plugin.id}: slot "${slot.id}" must be named "${plugin.id}.<name>"`);
      }
      const owner = slotOwners.get(slot.id);
      if (owner) errors.push(`Slot "${slot.id}" is declared by both ${owner} and ${plugin.id}`);
      slotOwners.set(slot.id, plugin.id);
    }
  }

  for (const plugin of plugins) {
    const seen = new Set<string>();
    for (const c of plugin.contributions ?? []) {
      const key = `${c.slot}/${c.id}`;
      if (seen.has(key)) errors.push(`${plugin.id}: two contributions "${c.id}" to slot "${c.slot}"`);
      seen.add(key);
      // Not an error: contributing to an optional plugin's slot is normal,
      // it just shows nothing while that plugin isn't registered.
      if (!slotOwners.has(c.slot)) {
        warnings.push(`${plugin.id}: contributes to slot "${c.slot}", which no registered plugin declares`);
      }
    }
  }

  return { errors, warnings };
}

/** `checkPluginGraph`, logging warnings and throwing one error listing every problem. */
export function assertPluginGraph(
  plugins: readonly GraphInput[],
  logger: Pick<Console, "warn"> = console
): void {
  const { errors, warnings } = checkPluginGraph(plugins);
  for (const warning of warnings) logger.warn(`[plugins] ${warning}`);
  if (errors.length > 0) {
    throw new Error(`Plugin registry is inconsistent:\n${errors.map(e => `  - ${e}`).join("\n")}`);
  }
}
