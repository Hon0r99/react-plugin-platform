import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { SessionUser } from "@repo/auth";
import {
  createEventBus,
  defineEvent,
  defineListener,
  type EmitterScope,
  type ListenerContext,
} from "./events";

const session: SessionUser = { userId: "u1", roles: [], permissions: [] };

// The emitter's contract and a listener's own, narrower copy of it.
const sent = defineEvent("tasks.task.completed", 1, z.object({ taskId: z.string(), tags: z.array(z.string()) }));
const received = defineEvent("tasks.task.completed", 1, z.object({ tags: z.array(z.string()) }));

function quietLogger() {
  return { error: vi.fn(), warn: vi.fn() };
}

function scope(overrides: Partial<EmitterScope> = {}): EmitterScope {
  return { pluginId: "tasks", session, isEnabled: () => true, ...overrides };
}

describe("defineEvent", () => {
  it("rejects names that aren't <pluginId>.<entity>.<verb>", () => {
    expect(() => defineEvent("completed", 1, z.object({}))).toThrow();
    expect(() => defineEvent("tasks.completed", 1, z.object({}))).toThrow();
  });

  it("rejects a non-positive or fractional version", () => {
    expect(() => defineEvent("tasks.task.completed", 0, z.object({}))).toThrow();
    expect(() => defineEvent("tasks.task.completed", 1.5, z.object({}))).toThrow();
  });
});

describe("createEventBus", () => {
  it("delivers the payload, parsed by the listener's schema, with the session", async () => {
    const handle = vi.fn();
    const bus = createEventBus([{ pluginId: "habits", listeners: [defineListener(received, "l", handle)] }]);

    await bus.emitterFor(scope()).emit(sent, { taskId: "t1", tags: ["run"] });

    expect(handle).toHaveBeenCalledWith({ tags: ["run"] }, expect.objectContaining({ session }));
  });

  it("matches on name and version: a v2 listener ignores v1 events", async () => {
    const handle = vi.fn();
    const v2 = defineEvent("tasks.task.completed", 2, z.object({}));
    const bus = createEventBus([{ pluginId: "habits", listeners: [defineListener(v2, "l", handle)] }]);

    await bus.emitterFor(scope()).emit(sent, { taskId: "t1", tags: [] });

    expect(handle).not.toHaveBeenCalled();
  });

  it("throws to the emitter when its own payload is invalid", async () => {
    const bus = createEventBus([]);
    await expect(
      bus.emitterFor(scope()).emit(sent, { taskId: 1 } as never)
    ).rejects.toThrow();
  });

  it("refuses an event outside the emitting plugin's namespace", async () => {
    const bus = createEventBus([]);
    await expect(
      bus.emitterFor(scope({ pluginId: "habits" })).emit(sent, { taskId: "t1", tags: [] })
    ).rejects.toThrow(/must be named "habits\.\*"/);
  });

  it("a throwing listener doesn't break the emitter or the other listeners", async () => {
    const logger = quietLogger();
    const ok = vi.fn();
    const bus = createEventBus(
      [
        { pluginId: "a", listeners: [defineListener(received, "boom", () => { throw new Error("boom"); })] },
        { pluginId: "b", listeners: [defineListener(received, "ok", ok)] },
      ],
      { logger }
    );

    await expect(bus.emitterFor(scope()).emit(sent, { taskId: "t1", tags: [] })).resolves.toBeUndefined();

    expect(ok).toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("a:boom failed"), expect.any(Error));
  });

  it("skips a listener whose schema the payload no longer fits", async () => {
    const logger = quietLogger();
    const handle = vi.fn();
    const strict = defineEvent("tasks.task.completed", 1, z.object({ habitId: z.string() }));
    const bus = createEventBus([{ pluginId: "habits", listeners: [defineListener(strict, "l", handle)] }], { logger });

    await bus.emitterFor(scope()).emit(sent, { taskId: "t1", tags: [] });

    expect(handle).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("skipped"), expect.anything());
  });

  it("doesn't call listeners of plugins disabled for this session", async () => {
    const handle = vi.fn();
    const bus = createEventBus([{ pluginId: "habits", listeners: [defineListener(received, "l", handle)] }]);

    await bus.emitterFor(scope({ isEnabled: id => id !== "habits" })).emit(sent, { taskId: "t1", tags: [] });

    expect(handle).not.toHaveBeenCalled();
  });

  it("stops waiting for a listener after timeoutMs", async () => {
    const logger = quietLogger();
    const bus = createEventBus(
      [{ pluginId: "slow", listeners: [defineListener(received, "l", () => new Promise(() => {}))] }],
      { logger, timeoutMs: 10 }
    );

    await bus.emitterFor(scope()).emit(sent, { taskId: "t1", tags: [] });

    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("longer than 10ms"));
  });

  it("a listener emits as its own plugin, and runaway chains stop at maxDepth", async () => {
    const logger = quietLogger();
    const ping = defineEvent("ping.ping.sent", 1, z.object({}));
    const handle = vi.fn((_: unknown, ctx: ListenerContext) => ctx.events.emit(ping, {}));
    const bus = createEventBus([{ pluginId: "ping", listeners: [defineListener(ping, "echo", handle)] }], {
      logger,
      maxDepth: 3,
    });

    await bus.emitterFor(scope({ pluginId: "ping" })).emit(ping, {});

    expect(handle).toHaveBeenCalledTimes(3);
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("dropped ping.ping.sent@1"));
  });
});
