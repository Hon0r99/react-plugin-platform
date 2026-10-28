import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { isPluginEnabledFor, type Installations } from "./installations";
import {
  getPluginSettings,
  GLOBAL_SCOPE,
  resetPluginSettings,
  savePluginSettings,
} from "./settings";

const { db } = vi.hoisted(() => ({
  db: {
    pluginInstallation: { findMany: vi.fn() },
    pluginSetting: { findMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
  },
}));

vi.mock("@repo/db", () => ({ db }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("isPluginEnabledFor", () => {
  const plugin = { id: "tasks" };
  const installs = (state?: { enabled: boolean; roleNames: string[] }): Installations =>
    new Map(state ? [["tasks", state]] : []);

  it("treats a plugin with no row as enabled for everyone", () => {
    expect(isPluginEnabledFor(plugin, installs(), undefined)).toBe(true);
  });

  it("disables for everyone, admins included", () => {
    const i = installs({ enabled: false, roleNames: [] });
    expect(isPluginEnabledFor(plugin, i, ["admin"])).toBe(false);
  });

  it("restricts to the listed roles", () => {
    const i = installs({ enabled: true, roleNames: ["beta"] });
    expect(isPluginEnabledFor(plugin, i, ["viewer", "beta"])).toBe(true);
    expect(isPluginEnabledFor(plugin, i, ["viewer"])).toBe(false);
    expect(isPluginEnabledFor(plugin, i, undefined)).toBe(false);
  });

  it("ignores the row of an alwaysEnabled plugin", () => {
    const i = installs({ enabled: false, roleNames: [] });
    expect(isPluginEnabledFor({ id: "tasks", alwaysEnabled: true }, i, [])).toBe(true);
  });
});

const schema = z.object({
  workMinutes: z.number().int().min(1).max(120).default(25),
  breakMinutes: z.number().int().min(1).max(60).default(5),
});

describe("getPluginSettings", () => {
  it("layers user over global over defaults", async () => {
    db.pluginSetting.findMany.mockResolvedValue([
      { scope: GLOBAL_SCOPE, values: { workMinutes: 30, breakMinutes: 10 } },
      { scope: "u1", values: { workMinutes: 50 } },
    ]);

    expect(await getPluginSettings("pomodoro", schema, "u1")).toEqual({
      workMinutes: 50,
      breakMinutes: 10,
    });
    expect(db.pluginSetting.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { pluginId: "pomodoro", scope: { in: [GLOBAL_SCOPE, "u1"] } } })
    );
  });
});

describe("savePluginSettings", () => {
  it("returns field errors and writes nothing for invalid values", async () => {
    const result = await savePluginSettings({
      pluginId: "pomodoro",
      schema,
      scope: "user",
      userId: "u1",
      values: { workMinutes: 0, breakMinutes: 5 },
    });
    expect(result.ok).toBe(false);
    expect(result.ok === false && Object.keys(result.fieldErrors)).toEqual(["workMinutes"]);
    expect(db.pluginSetting.upsert).not.toHaveBeenCalled();
  });

  it("stores only what differs from the global defaults for a user", async () => {
    db.pluginSetting.findMany.mockResolvedValue([
      { scope: GLOBAL_SCOPE, values: { breakMinutes: 10 } },
    ]);
    await savePluginSettings({
      pluginId: "pomodoro",
      schema,
      scope: "user",
      userId: "u1",
      values: { workMinutes: 40, breakMinutes: 10 },
    });
    expect(db.pluginSetting.upsert).toHaveBeenCalledWith({
      where: { pluginId_scope: { pluginId: "pomodoro", scope: "u1" } },
      create: { pluginId: "pomodoro", scope: "u1", userId: "u1", values: { workMinutes: 40 } },
      update: { values: { workMinutes: 40 } },
    });
  });

  it("deletes the global row when every value equals the schema default", async () => {
    await savePluginSettings({
      pluginId: "pomodoro",
      schema,
      scope: "global",
      userId: "admin1",
      values: { workMinutes: 25, breakMinutes: 5 },
    });
    expect(db.pluginSetting.upsert).not.toHaveBeenCalled();
    expect(db.pluginSetting.deleteMany).toHaveBeenCalledWith({
      where: { pluginId: "pomodoro", scope: GLOBAL_SCOPE },
    });
  });

  it("never ties the global row to the saving admin", async () => {
    await savePluginSettings({
      pluginId: "pomodoro",
      schema,
      scope: "global",
      userId: "admin1",
      values: { workMinutes: 30, breakMinutes: 5 },
    });
    expect(db.pluginSetting.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ scope: GLOBAL_SCOPE, userId: null }),
      })
    );
  });
});

describe("resetPluginSettings", () => {
  it("deletes only the caller's own row for user scope", async () => {
    await resetPluginSettings({ pluginId: "pomodoro", scope: "user", userId: "u1" });
    expect(db.pluginSetting.deleteMany).toHaveBeenCalledWith({
      where: { pluginId: "pomodoro", scope: "u1" },
    });
  });
});
