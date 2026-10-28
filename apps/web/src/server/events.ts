/**
 * Server-only. The plugin event bus (ROADMAP E5, ADR-005): which plugins
 * listen to which events. A plugin with listeners exports them from its
 * `./listeners` subpath; `pnpm --filter web run check-api-routes` checks
 * that every registered plugin exporting `./listeners` has an entry here.
 */
import { createEventBus, type EventEmitter, type PluginListeners } from "@repo/trpc";
import type { SessionUser } from "@repo/auth";
import { isPluginEnabledFor, type Installations } from "@repo/core-plugins";
import { plugins } from "@/core/plugins/registry";

import { habitsPlugin } from "@repo/plugin-habits";
import { habitsListeners } from "@repo/plugin-habits/listeners";

const registrations: PluginListeners[] = [
  { pluginId: habitsPlugin.id, listeners: habitsListeners },
];

const eventBus = createEventBus(registrations);
const pluginsById = new Map(plugins.map(p => [p.id, p]));

/**
 * The emitter a plugin's procedures get as `ctx.events`. Listeners of
 * plugins that are off for this user (ADR-004) are skipped, the same way
 * their pages and API are.
 */
export function eventsFor(
  pluginId: string,
  session: SessionUser | null,
  installations: Installations
): EventEmitter {
  return eventBus.emitterFor({
    pluginId,
    session,
    isEnabled: id => {
      const plugin = pluginsById.get(id);
      return plugin !== undefined && isPluginEnabledFor(plugin, installations, session?.roles);
    },
  });
}
