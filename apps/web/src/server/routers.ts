/**
 * Server-only registry of plugin tRPC routers, keyed by manifest id.
 * Served by the single dynamic route
 * `apps/web/src/app/api/trpc/[plugin]/[...trpc]/route.ts` (see ADR-003).
 *
 * Never import this from client code: every router pulls in `@repo/db`.
 *
 * Each entry pairs a plugin's manifest with its router, so the URL key is
 * always the manifest's own `id` -- there's no second copy of the string to
 * mistype. `pnpm --filter web run check-api-routes` checks that every
 * registered plugin exporting `./router` has an entry here, and vice versa.
 */
import type { AnyRouter } from "@trpc/server";
import { toCatalogEntry, type PluginManifest } from "@repo/plugin-contract";
import { plugins } from "@/core/plugins/registry";

import { adminLitePlugin } from "@repo/plugin-admin-lite";
import { createAdminRouter } from "@repo/plugin-admin-lite/router";
import { announcementsPlugin } from "@repo/plugin-announcements";
import { announcementsRouter } from "@repo/plugin-announcements/router";
import { habitsPlugin } from "@repo/plugin-habits";
import { habitsRouter } from "@repo/plugin-habits/router";
import { journalPlugin } from "@repo/plugin-journal";
import { journalRouter } from "@repo/plugin-journal/router";
import { pomodoroPlugin } from "@repo/plugin-pomodoro";
import { pomodoroRouter } from "@repo/plugin-pomodoro/router";
import { profilePlugin } from "@repo/plugin-profile";
import { profileRouter } from "@repo/plugin-profile/router";
import { tasksPlugin } from "@repo/plugin-tasks";
import { tasksRouter } from "@repo/plugin-tasks/router";

// admin-lite's Plugins tab manages every registered plugin, but a plugin
// can't import the registry itself -- so it gets the catalog from here.
const adminRouter = createAdminRouter(plugins.map(toCatalogEntry));

const entries: [PluginManifest, AnyRouter][] = [
  [adminLitePlugin, adminRouter],
  [announcementsPlugin, announcementsRouter],
  [habitsPlugin, habitsRouter],
  [journalPlugin, journalRouter],
  [pomodoroPlugin, pomodoroRouter],
  [profilePlugin, profileRouter],
  [tasksPlugin, tasksRouter],
];

export type MountedPlugin = { plugin: PluginManifest; router: AnyRouter };

function buildRouterMap(list: [PluginManifest, AnyRouter][]): ReadonlyMap<string, MountedPlugin> {
  const map = new Map<string, MountedPlugin>();
  for (const [plugin, router] of list) {
    if (map.has(plugin.id)) {
      throw new Error(`Duplicate plugin router id "${plugin.id}" in server/routers.ts`);
    }
    map.set(plugin.id, { plugin, router });
  }
  return map;
}

// A Map, not a plain object: a URL segment like "__proto__" or "toString"
// must not resolve to anything.
export const pluginRouters = buildRouterMap(entries);
