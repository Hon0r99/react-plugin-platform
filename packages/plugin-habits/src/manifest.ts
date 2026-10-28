import type { PluginManifest } from "@repo/plugin-contract";
import { HabitsPage } from "./HabitsPage";
import { PLUGIN_ID } from "./id";

export const habitsPlugin: PluginManifest = {
  id: PLUGIN_ID,
  name: "Habits",
  version: "1.0.0",
  nav: [{ label: "Habits", href: "/habits", order: 30 }],
  routes: [
    {
      path: "/habits",
      component: HabitsPage,
      // No requiredPermissions — same "strictly private, any authenticated
      // user" model as plugin-tasks.
    },
  ],
};
