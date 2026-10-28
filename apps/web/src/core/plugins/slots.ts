import { hasPermissions } from "@repo/core-rbac";
import type { PluginManifest, SlotContribution } from "@repo/plugin-contract";

export type ResolvedContribution = { id: string; contribution: SlotContribution };

/**
 * What goes into each slot `owner` declares (ADR-005): contributions from
 * `enabledPlugins` the user has the permissions for, sorted by `order`.
 * Ids are prefixed with the contributor's id so two plugins can't collide.
 * Only `owner`'s own slots: a page never receives another plugin's slots.
 */
export function slotContentsFor(
  owner: PluginManifest,
  enabledPlugins: PluginManifest[],
  granted: string[] | undefined
): Record<string, ResolvedContribution[]> {
  const result: Record<string, ResolvedContribution[]> = {};
  for (const { id: slotId } of owner.slots ?? []) {
    result[slotId] = enabledPlugins
      .flatMap(p =>
        (p.contributions ?? [])
          .filter(c => c.slot === slotId && hasPermissions(granted, c.requiredPermissions))
          .map(c => ({ id: `${p.id}.${c.id}`, contribution: c }))
      )
      .sort((a, b) => (a.contribution.order ?? 0) - (b.contribution.order ?? 0));
  }
  return result;
}
