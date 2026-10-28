import type { PluginManifest } from "@repo/plugin-contract";
import { AdminPage } from "./AdminPage";
import { PLUGIN_ID } from "./id";

export const adminLitePlugin: PluginManifest = {
  id: PLUGIN_ID,
  name: "Admin",
  version: "1.0.0",
  // Can't be switched off from its own Plugins tab -- that would lock every
  // admin out of the page needed to switch it back on.
  alwaysEnabled: true,
  nav: [{ label: "Admin", href: "/admin", order: 1 }],
  routes: [
    {
      path: "/admin",
      component: AdminPage,
      requiredPermissions: ["admin.access"],
    },
  ],
};