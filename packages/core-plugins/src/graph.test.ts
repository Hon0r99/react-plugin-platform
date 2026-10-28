import { describe, expect, it, vi } from "vitest";
import { assertPluginGraph, checkPluginGraph } from "./graph";

const base = { id: "a", version: "1.0.0" };

describe("checkPluginGraph: dependsOn", () => {
  it("accepts a registered dependency whose version satisfies the range", () => {
    const result = checkPluginGraph([
      { id: "tasks", version: "1.4.0" },
      { id: "habits", version: "1.0.0", dependsOn: { tasks: "^1.0.0" } },
    ]);
    expect(result).toEqual({ errors: [], warnings: [] });
  });

  it("rejects a missing dependency, an incompatible version, a bad range and a self-dependency", () => {
    const { errors } = checkPluginGraph([
      { id: "tasks", version: "2.0.0" },
      { id: "habits", version: "1.0.0", dependsOn: { tasks: "^1.0.0", journal: "*", x: "not a range", habits: "*" } },
    ]);
    expect(errors).toEqual(
      expect.arrayContaining([
        "habits depends on tasks ^1.0.0, but tasks is 2.0.0",
        "habits depends on journal *, which isn't registered",
        'habits: dependsOn.x "not a range" isn\'t a valid semver range',
        "habits: depends on itself",
      ])
    );
    expect(errors).toHaveLength(4);
  });

  it("rejects duplicate ids and a non-semver version", () => {
    const { errors } = checkPluginGraph([base, { ...base, version: "one" }]);
    expect(errors).toEqual(['Two plugins have the id "a"', 'a: version "one" isn\'t valid semver']);
  });
});

describe("checkPluginGraph: slots", () => {
  const Component = () => null;

  it("requires slot ids to be namespaced by their owner and declared once", () => {
    const { errors } = checkPluginGraph([
      { id: "profile", version: "1.0.0", slots: [{ id: "profile.sections" }, { id: "sections" }] },
      { id: "other", version: "1.0.0", slots: [{ id: "profile.sections" }] },
    ]);
    expect(errors).toEqual([
      'profile: slot "sections" must be named "profile.<name>"',
      'other: slot "profile.sections" must be named "other.<name>"',
      'Slot "profile.sections" is declared by both profile and other',
    ]);
  });

  it("warns (doesn't fail) on a contribution to an undeclared slot; rejects duplicate contributions", () => {
    const { errors, warnings } = checkPluginGraph([
      {
        id: "habits",
        version: "1.0.0",
        contributions: [
          { slot: "profile.sections", id: "streaks", component: Component },
          { slot: "profile.sections", id: "streaks", component: Component },
        ],
      },
    ]);
    expect(errors).toEqual(['habits: two contributions "streaks" to slot "profile.sections"']);
    expect(warnings[0]).toContain('slot "profile.sections", which no registered plugin declares');
  });
});

describe("assertPluginGraph", () => {
  it("throws listing every error, logs warnings", () => {
    const logger = { warn: vi.fn() };
    expect(() =>
      assertPluginGraph([{ id: "habits", version: "1.0.0", dependsOn: { tasks: "^1.0.0" } }], logger)
    ).toThrow(/habits depends on tasks \^1\.0\.0, which isn't registered/);

    assertPluginGraph(
      [{ id: "habits", version: "1.0.0", contributions: [{ slot: "x.y", id: "z", component: () => null }] }],
      logger
    );
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });
});
