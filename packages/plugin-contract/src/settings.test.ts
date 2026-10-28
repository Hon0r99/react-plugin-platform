import { describe, expect, it } from "vitest";
import { z } from "zod";
import { describeSettings, resolveSettings, settingsOverrides } from "./settings";

const schema = z.object({
  workMinutes: z.number().int().min(1).max(120).default(25).meta({ title: "Focus length" }),
  sound: z.boolean().default(true),
  theme: z.enum(["light", "dark"]).default("light"),
  label: z.string().max(10).default(""),
});

describe("resolveSettings", () => {
  it("returns schema defaults when nothing is stored", () => {
    expect(resolveSettings(schema, [])).toEqual({
      workMinutes: 25,
      sound: true,
      theme: "light",
      label: "",
    });
  });

  it("prefers the most specific layer, field by field", () => {
    const user = { workMinutes: 50 };
    const global = { workMinutes: 30, sound: false };
    expect(resolveSettings(schema, [user, global])).toMatchObject({
      workMinutes: 50,
      sound: false,
      theme: "light",
    });
  });

  it("falls through a stored value that no longer fits the schema", () => {
    // e.g. written when max was 240, or when the field was a string
    const user = { workMinutes: 200, theme: "solarized" };
    const global = { workMinutes: "45" };
    expect(resolveSettings(schema, [user, global])).toMatchObject({
      workMinutes: 25,
      theme: "light",
    });
  });

  it("ignores keys the schema no longer has and non-object rows", () => {
    expect(resolveSettings(schema, [{ removed: 1 }, null, "garbage", [1]])).toEqual(
      resolveSettings(schema, [])
    );
  });

  it("falls back to defaults when an object-level rule rejects the merge", () => {
    const ranged = z
      .object({ min: z.number().default(1), max: z.number().default(10) })
      .refine(v => v.min <= v.max);
    expect(resolveSettings(ranged, [{ min: 20 }])).toEqual({ min: 1, max: 10 });
  });

  it("throws on a field without a default", () => {
    expect(() => resolveSettings(z.object({ x: z.number() }), [])).toThrow(/no \.default/);
  });
});

describe("describeSettings", () => {
  it("describes each supported field kind", () => {
    expect(describeSettings(schema)).toEqual([
      { key: "workMinutes", label: "Focus length", type: "integer", default: 25, minimum: 1, maximum: 120 },
      { key: "sound", label: "Sound", type: "boolean", default: true },
      { key: "theme", label: "Theme", type: "enum", default: "light", options: ["light", "dark"] },
      { key: "label", label: "Label", type: "string", default: "", minLength: undefined, maxLength: 10 },
    ]);
  });

  it("rejects fields without a default", () => {
    expect(() => describeSettings(z.object({ x: z.number() }))).toThrow(/no \.default/);
  });

  it("rejects nested objects and arrays", () => {
    expect(() =>
      describeSettings(z.object({ tags: z.array(z.string()).default([]) }))
    ).toThrow(/unsupported type/);
  });
});

describe("settingsOverrides", () => {
  it("keeps only values that differ from the base", () => {
    expect(
      settingsOverrides({ workMinutes: 25, sound: false }, { workMinutes: 25, sound: true })
    ).toEqual({ sound: false });
  });
});
