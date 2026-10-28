import type { PluginManifest } from "@repo/plugin-contract";
import { TasksPage } from "./TasksPage";
import { TaskSummaryWidget } from "./TaskSummaryWidget";
import { PLUGIN_ID } from "./id";

export const tasksPlugin: PluginManifest = {
  id: PLUGIN_ID,
  name: "Tasks",
  version: "1.0.0",
  nav: [{ label: "Tasks", href: "/tasks", order: 20 }],
  routes: [
    {
      path: "/tasks",
      component: TasksPage,
      // No requiredPermissions: every authenticated user manages their own
      // task list, and tasks are strictly private — there is no "view
      // everyone's tasks" permission. See router.ts.
    },
  ],
  widgets: [{ id: "tasks-summary", component: TaskSummaryWidget, order: 10 }],
};
