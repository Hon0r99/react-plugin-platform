"use server";

import { revalidatePath } from "next/cache";
import {
  resetPluginSettings,
  savePluginSettings,
  type SaveSettingsResult,
  type SettingsScope,
} from "@repo/core-plugins";
import { getSession } from "@/core/auth/getSession";
import { canEditScope, settingsPluginsFor, type PluginWithSettings } from "./settingsAccess";

export type SettingsActionResult = SaveSettingsResult | { ok: false; error: string };

// Server actions are public POST endpoints: every argument is untrusted and
// every check the page does has to be repeated here.
async function authorize(
  pluginId: unknown,
  scope: unknown
): Promise<
  | { ok: true; plugin: PluginWithSettings; scope: SettingsScope; userId: string }
  | { ok: false; error: string }
> {
  const session = await getSession();
  if (!session) return { ok: false, error: "Not signed in" };
  if (scope !== "user" && scope !== "global") return { ok: false, error: "Invalid scope" };

  const plugin = (await settingsPluginsFor(session)).find(p => p.id === pluginId);
  if (!plugin) return { ok: false, error: "Plugin not found" };
  if (!canEditScope(session, scope)) return { ok: false, error: "Forbidden" };

  return { ok: true, plugin, scope, userId: session.userId };
}

export async function saveSettings(
  pluginId: string,
  scope: SettingsScope,
  values: unknown
): Promise<SettingsActionResult> {
  const auth = await authorize(pluginId, scope);
  if (!auth.ok) return auth;

  const result = await savePluginSettings({
    pluginId: auth.plugin.id,
    schema: auth.plugin.settings,
    scope: auth.scope,
    userId: auth.userId,
    values,
  });
  if (result.ok) revalidatePath("/settings");
  return result;
}

export async function resetSettings(
  pluginId: string,
  scope: SettingsScope
): Promise<SettingsActionResult> {
  const auth = await authorize(pluginId, scope);
  if (!auth.ok) return auth;

  await resetPluginSettings({ pluginId: auth.plugin.id, scope: auth.scope, userId: auth.userId });
  revalidatePath("/settings");
  return { ok: true };
}
