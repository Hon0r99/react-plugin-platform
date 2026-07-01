import type { PluginManifest } from "@repo/plugin-contract";
import { helloPlugin } from "@repo/plugin-hello";
import { adminLitePlugin } from "@repo/plugin-admin-lite";
import { profilePlugin } from "@repo/plugin-profile";
import { tasksPlugin } from "@repo/plugin-tasks";

export const plugins: PluginManifest[] = [adminLitePlugin, helloPlugin, tasksPlugin, profilePlugin];