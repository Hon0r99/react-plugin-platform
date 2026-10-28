import type { PluginManifest } from "@repo/plugin-contract";
import { JournalListPage } from "./JournalListPage";
import { JournalEntryPage } from "./JournalEntryPage";
import { JournalTodayWidget } from "./JournalTodayWidget";
import { PLUGIN_ID } from "./id";

export const journalPlugin: PluginManifest = {
  id: PLUGIN_ID,
  name: "Journal",
  version: "1.0.0",
  nav: [{ label: "Journal", href: "/journal", order: 30 }],
  routes: [
    {
      path: "/journal",
      component: JournalListPage,
      // No requiredPermissions: like tasks/habits, journal entries are
      // strictly private to their owner — no "view everyone's journal"
      // permission exists.
    },
    {
      // First plugin route with a `:segment` token — see ROADMAP.md P9.
      path: "/journal/:date",
      component: JournalEntryPage,
    },
  ],
  widgets: [{ id: "journal-today", component: JournalTodayWidget, order: 30 }],
};
