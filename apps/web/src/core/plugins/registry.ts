import type { PluginManifest } from "@repo/plugin-contract";
import { helloPlugin } from "@repo/plugin-hello";
import { adminLitePlugin } from "@repo/plugin-admin-lite";
import { profilePlugin } from "@repo/plugin-profile";
import { tasksPlugin } from "@repo/plugin-tasks";
import { habitsPlugin } from "@repo/plugin-habits";
import { pomodoroPlugin } from "@repo/plugin-pomodoro";
import { announcementsPlugin } from "@repo/plugin-announcements";
import { journalPlugin } from "@repo/plugin-journal";

export const plugins: PluginManifest[] = [
  adminLitePlugin,
  helloPlugin,
  announcementsPlugin,
  tasksPlugin,
  habitsPlugin,
  pomodoroPlugin,
  profilePlugin,
  journalPlugin,
];
