import type { PluginManifest } from "@repo/plugin-contract";
import { HabitsPage } from "./HabitsPage";
import { HabitsProfileSection } from "./HabitsProfileSection";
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
  // Fills Profile's slot if Profile is there; nothing happens if it isn't.
  contributions: [{ slot: "profile.sections", id: "streaks", component: HabitsProfileSection }],
  // listeners.ts is written against Tasks' `tasks.task.completed@1`. A
  // Tasks 2.x may have changed that, so the host refuses to start until
  // someone checks and bumps this range (ADR-005).
  dependsOn: { tasks: "^1.0.0" },
};
