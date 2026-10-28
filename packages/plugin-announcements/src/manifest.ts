import type { PluginManifest } from "@repo/plugin-contract";
import { AnnouncementsPage } from "./AnnouncementsPage";
import { LatestAnnouncementWidget } from "./LatestAnnouncementWidget";
import { PLUGIN_ID } from "./id";

export const announcementsPlugin: PluginManifest = {
  id: PLUGIN_ID,
  name: "Announcements",
  version: "1.0.0",
  nav: [{ label: "Announcements", href: "/announcements", order: 15 }],
  routes: [
    {
      path: "/announcements",
      component: AnnouncementsPage,
      // No requiredPermissions: every authenticated user can read the
      // list. Writing is gated inside the router (announcements.manage) —
      // the page itself checks the same permission client-side to hide
      // the compose/edit/delete UI, see AnnouncementsPage.tsx.
    },
  ],
  widgets: [{ id: "latest-announcement", component: LatestAnnouncementWidget, order: 5 }],
  permissions: ["announcements.manage"],
};
