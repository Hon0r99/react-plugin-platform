import type { PluginManifest } from "@repo/plugin-contract";
import { ProfilePage } from "./ProfilePage";
import { PLUGIN_ID, PROFILE_SECTIONS_SLOT } from "./id";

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
  slots: [
    {
      id: PROFILE_SECTIONS_SLOT,
      description: "A card between Details and Password. Self-contained, no props.",
    },
  ],
};
