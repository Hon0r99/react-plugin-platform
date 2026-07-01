import type { PluginManifest } from "@repo/plugin-contract";
import { PomodoroPage } from "./PomodoroPage";

export const pomodoroPlugin: PluginManifest = {
  id: "pomodoro",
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
};
