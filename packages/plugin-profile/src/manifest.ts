import type { PluginManifest } from "@repo/plugin-contract";
import { ProfilePage } from "./ProfilePage";
import { PLUGIN_ID } from "./id";

export const profilePlugin: PluginManifest = {
  id: PLUGIN_ID,
  name: "Profile",
  version: "1.0.0",
  nav: [{ label: "Profile", href: "/profile", order: 100 }],
  routes: [
    {
      path: "/profile",
      component: ProfilePage,
      // No requiredPermissions: managing your own account is available to
      // any authenticated user, regardless of role.
    },
  ],
};
