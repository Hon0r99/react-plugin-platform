import { db, type Prisma } from "@repo/db";
import {
  resolveSettings,
  settingsOverrides,
  type PluginSettingsSchema,
  type SettingsValues,
} from "@repo/plugin-contract";
import type { z } from "zod";

/** `PluginSetting.scope` of the admin-set defaults row. */
export const GLOBAL_SCOPE = "global";

export type SettingsScope = "user" | "global";

export type SettingLayers = {
  /** The user's own overrides, if they saved any. */
  user: unknown;
  /** The admin-set defaults for everyone, if any. */
  global: unknown;
};

/** Raw stored rows for one plugin: the global row and, if `userId` is given, the user's row. */
export async function loadSettingLayers(
  pluginId: string,
  userId: string | null
): Promise<SettingLayers> {
  const scopes = userId ? [GLOBAL_SCOPE, userId] : [GLOBAL_SCOPE];
  const rows = await db.pluginSetting.findMany({
    where: { pluginId, scope: { in: scopes } },
    select: { scope: true, values: true },
  });
  const byScope = new Map(rows.map(r => [r.scope, r.values]));
  return {
    user: userId ? byScope.get(userId) : undefined,
    global: byScope.get(GLOBAL_SCOPE),
  };
}

/**
 * The effective settings for a user: their own value, else the admin's
 * global default, else the schema default -- per field, each re-validated
 * (see `resolveSettings`). What a plugin's router calls.
 */
export async function getPluginSettings<S extends PluginSettingsSchema>(
  pluginId: string,
  schema: S,
  userId: string
): Promise<z.output<S>> {
  const layers = await loadSettingLayers(pluginId, userId);
  return resolveSettings(schema, [layers.user, layers.global]);
}

export type SaveSettingsResult =
  | { ok: true }
  | { ok: false; fieldErrors: Record<string, string> };

/**
 * Validates `values` against the schema and stores only the fields that
 * differ from the layer below (global defaults for a user, schema defaults
 * for global). Nothing left to store deletes the row instead.
 *
 * Authorization (who may write the global row, whether the plugin is
 * enabled for the caller) is the caller's job.
 */
export async function savePluginSettings(input: {
  pluginId: string;
  schema: PluginSettingsSchema;
  scope: SettingsScope;
  userId: string;
  values: unknown;
}): Promise<SaveSettingsResult> {
  const parsed = input.schema.safeParse(input.values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      fieldErrors[key] ??= issue.message;
    }
    return { ok: false, fieldErrors };
  }

  let base: SettingsValues;
  if (input.scope === "user") {
    const { global } = await loadSettingLayers(input.pluginId, null);
    base = resolveSettings(input.schema, [global]);
  } else {
    base = resolveSettings(input.schema, []);
  }
  const overrides = settingsOverrides(parsed.data, base);

  const scope = input.scope === "user" ? input.userId : GLOBAL_SCOPE;
  const where = { pluginId_scope: { pluginId: input.pluginId, scope } };
  if (Object.keys(overrides).length === 0) {
    await db.pluginSetting.deleteMany({ where: { pluginId: input.pluginId, scope } });
    return { ok: true };
  }
  const values = overrides as Prisma.InputJsonObject;
  await db.pluginSetting.upsert({
    where,
    create: {
      pluginId: input.pluginId,
      scope,
      userId: input.scope === "user" ? input.userId : null,
      values,
    },
    update: { values },
  });
  return { ok: true };
}

/** Drops the stored row, so the scope falls back to the layer below. */
export async function resetPluginSettings(input: {
  pluginId: string;
  scope: SettingsScope;
  userId: string;
}): Promise<void> {
  const scope = input.scope === "user" ? input.userId : GLOBAL_SCOPE;
  await db.pluginSetting.deleteMany({ where: { pluginId: input.pluginId, scope } });
}
