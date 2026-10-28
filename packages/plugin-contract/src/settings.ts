import { z } from "zod";

/**
 * A plugin's settings schema (`PluginManifest.settings`, ROADMAP E4): a flat
 * `z.object` whose fields are booleans, numbers, strings or string enums,
 * each with a `.default()`. Labels come from `.meta({ title, description })`.
 *
 * Flat and fully defaulted on purpose: the host renders the form from this
 * schema without plugin code, and a user who never opened the settings page
 * must still get a complete, valid object.
 */
export type PluginSettingsSchema = z.ZodObject;

export type SettingsValues = Record<string, unknown>;

/** One form field, derived from a settings schema by `describeSettings`. */
export type SettingsField =
  | (BaseField & { type: "boolean"; default: boolean })
  | (BaseField & {
      type: "number" | "integer";
      default: number;
      minimum?: number;
      maximum?: number;
    })
  | (BaseField & { type: "string"; default: string; minLength?: number; maxLength?: number })
  | (BaseField & { type: "enum"; default: string; options: string[] });

type BaseField = { key: string; label: string; description?: string };

type JsonSchemaProperty = {
  type?: string;
  enum?: unknown[];
  default?: unknown;
  title?: string;
  description?: string;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
};

/**
 * Turns a settings schema into serializable form fields (via zod's own JSON
 * Schema export, so it doesn't depend on zod internals). Throws if a field
 * has no default or isn't one of the supported kinds -- a plugin bug that
 * should fail loudly, not render a half-working form.
 */
export function describeSettings(schema: PluginSettingsSchema): SettingsField[] {
  const json = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as {
    properties?: Record<string, JsonSchemaProperty>;
  };

  return Object.entries(json.properties ?? {}).map(([key, prop]) => {
    if (!("default" in prop)) {
      throw new Error(`Setting "${key}" has no .default() -- every setting needs one`);
    }
    const base: BaseField = {
      key,
      label: prop.title ?? humanize(key),
      ...(prop.description ? { description: prop.description } : {}),
    };

    if (prop.enum && prop.enum.every(v => typeof v === "string")) {
      return { ...base, type: "enum", default: prop.default as string, options: prop.enum as string[] };
    }
    switch (prop.type) {
      case "boolean":
        return { ...base, type: "boolean", default: prop.default as boolean };
      case "number":
      case "integer":
        return {
          ...base,
          type: prop.type,
          default: prop.default as number,
          minimum: prop.minimum,
          maximum: prop.maximum,
        };
      case "string":
        return {
          ...base,
          type: "string",
          default: prop.default as string,
          minLength: prop.minLength,
          maxLength: prop.maxLength,
        };
      default:
        throw new Error(
          `Setting "${key}" has unsupported type ${JSON.stringify(prop.type ?? prop)} -- ` +
            `use a boolean, number, string or string enum`
        );
    }
  });
}

/**
 * Merges stored setting layers into one valid object, field by field.
 * `layers` go from most to least specific (e.g. `[userRow, globalRow]`).
 *
 * Each stored value is re-validated against the *current* field schema, so
 * a row written before a schema change can't break the plugin: a value that
 * no longer fits (type changed, range narrowed) falls through to the next
 * layer and finally to the field's default; keys the schema dropped are
 * ignored; fields added since the row was written get their default.
 */
export function resolveSettings<S extends PluginSettingsSchema>(
  schema: S,
  layers: readonly unknown[]
): z.output<S> {
  const merged: SettingsValues = {};
  for (const [key, field] of Object.entries(schema.shape)) {
    merged[key] = resolveField(key, field, layers);
  }
  // Object-level rules (e.g. a .refine across two fields) can still reject
  // a combination of individually valid values; then fall back to defaults.
  const whole = schema.safeParse(merged);
  if (whole.success) return whole.data;
  return layers.length > 0 ? resolveSettings(schema, []) : schema.parse(merged);
}

function resolveField(key: string, field: z.ZodType, layers: readonly unknown[]): unknown {
  for (const layer of layers) {
    if (!isRecord(layer) || !Object.hasOwn(layer, key)) continue;
    const parsed = field.safeParse(layer[key]);
    if (parsed.success) return parsed.data;
  }
  const fallback = field.safeParse(undefined);
  if (!fallback.success) {
    throw new Error(`Setting "${key}" has no .default() -- every setting needs one`);
  }
  return fallback.data;
}

/**
 * The subset of `values` that differs from `base` (what the layer below
 * would resolve to). Only these get stored, so a field the user never
 * changed keeps following the admin's global default when that changes.
 */
export function settingsOverrides(values: SettingsValues, base: SettingsValues): SettingsValues {
  const out: SettingsValues = {};
  for (const [key, value] of Object.entries(values)) {
    if (!Object.is(value, base[key])) out[key] = value;
  }
  return out;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function humanize(key: string): string {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}
