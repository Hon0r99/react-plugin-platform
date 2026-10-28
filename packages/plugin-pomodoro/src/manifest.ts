import type { PluginManifest } from "@repo/plugin-contract";
import { PomodoroPage } from "./PomodoroPage";
import { PLUGIN_ID } from "./id";
import { pomodoroSettings } from "./settings";

export const pomodoroPlugin: PluginManifest = {
  id: PLUGIN_ID,
  name: "Pomodoro",
  version: "1.0.0",
  nav: [{ label: "Pomodoro", href: "/pomodoro", order: 25 }],
  routes: [
    {
      path: "/pomodoro",
      component: PomodoroPage,
      // No requiredPermissions — same "strictly private, any authenticated
      // user" model as plugin-tasks / plugin-habits.
    },
  ],
  settings: pomodoroSettings,
};
