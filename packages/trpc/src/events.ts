import type { z } from "zod";
import type { SessionUser } from "@repo/auth";

/**
 * Plugin-to-plugin events (ROADMAP E5, ADR-005). A plugin emits a fact
 * about its own data ("a task was completed"); other plugins react to it
 * without importing the emitter. In-process: listeners run in the same
 * request, before the emitting mutation returns.
 */

/**
 * An event contract: a name, a major version and the payload schema.
 *
 * Names are `<pluginId>.<entity>.<pastTenseVerb>` (`tasks.task.completed`);
 * a plugin may only emit names under its own id. A breaking payload change
 * is a new `version`, never an edit of the old one.
 *
 * Both sides call `defineEvent` with their own copy of the schema: the
 * emitter's describes what it sends, a listener's describes the subset it
 * relies on. The bus checks the payload against both.
 */
export type EventDefinition<S extends z.ZodType = z.ZodType> = {
  name: string;
  version: number;
  schema: S;
};

export function defineEvent<S extends z.ZodType>(
  name: string,
  version: number,
  schema: S
): EventDefinition<S> {
  if (!/^[a-z0-9-]+(\.[a-zA-Z0-9]+){2,}$/.test(name)) {
    throw new Error(`Event name "${name}" must look like "<pluginId>.<entity>.<verb>"`);
  }
  if (!Number.isInteger(version) || version < 1) {
    throw new Error(`Event "${name}" needs a positive integer version, got ${version}`);
  }
  return { name, version, schema };
}

/** `tasks.task.completed@1` -- how events are matched and logged. */
export function eventKey(event: Pick<EventDefinition, "name" | "version">): string {
  return `${event.name}@${event.version}`;
}

export type EventEmitter = {
  /**
   * Validates `payload` against the event's schema (a mismatch throws: it's
   * a bug in the emitting plugin), then runs every matching listener.
   * Never throws because of a listener: their failures are logged.
   * Call it after your own write succeeded.
   */
  emit<S extends z.ZodType>(event: EventDefinition<S>, payload: z.input<S>): Promise<void>;
};

export type ListenerContext = {
  /** Who caused the event. Listeners act on this user's behalf. */
  session: SessionUser | null;
  /** Emits as the listener's plugin, one level deeper (see `maxDepth`). */
  events: EventEmitter;
};

export type EventListener = {
  event: EventDefinition;
  /** Shown in logs: `<pluginId>:<name>`. */
  name: string;
  handle(payload: unknown, ctx: ListenerContext): unknown;
};

export function defineListener<S extends z.ZodType>(
  event: EventDefinition<S>,
  name: string,
  handle: (payload: z.output<S>, ctx: ListenerContext) => unknown
): EventListener {
  return { event, name, handle: handle as EventListener["handle"] };
}

/** One plugin's listeners, as the host registers them. */
export type PluginListeners = { pluginId: string; listeners: EventListener[] };

export type EventLogger = Pick<Console, "error" | "warn">;

export type EventBusOptions = {
  logger?: EventLogger;
  /** A listener still running after this is logged and no longer awaited. */
  timeoutMs?: number;
  /** Listeners emitting events that trigger listeners... stops here. */
  maxDepth?: number;
};

export type EmitterScope = {
  /** The plugin doing the emitting. It may only emit `<pluginId>.*` events. */
  pluginId: string;
  session: SessionUser | null;
  /** Whether a listener's plugin is enabled for this session (ADR-004). */
  isEnabled: (pluginId: string) => boolean;
};

export type EventBus = {
  emitterFor(scope: EmitterScope): EventEmitter;
};

/** For callers that have no bus (tests, scripts): drops every event. */
export const noopEvents: EventEmitter = { emit: async () => {} };

const TIMED_OUT = Symbol("timed out");

export function createEventBus(
  registrations: PluginListeners[],
  { logger = console, timeoutMs = 5_000, maxDepth = 3 }: EventBusOptions = {}
): EventBus {
  const byKey = new Map<string, { pluginId: string; listener: EventListener }[]>();
  for (const { pluginId, listeners } of registrations) {
    for (const listener of listeners) {
      const key = eventKey(listener.event);
      byKey.set(key, [...(byKey.get(key) ?? []), { pluginId, listener }]);
    }
  }

  async function runListener(
    pluginId: string,
    listener: EventListener,
    key: string,
    payload: unknown,
    ctx: ListenerContext
  ) {
    const label = `${pluginId}:${listener.name}`;
    // The listener's own schema: the emitter may have changed the payload
    // in a way this listener can't handle. Skip it instead of guessing.
    const parsed = listener.event.schema.safeParse(payload);
    if (!parsed.success) {
      logger.error(`[events] ${label} skipped ${key}: payload doesn't match its schema`, parsed.error.issues);
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        Promise.resolve().then(() => listener.handle(parsed.data, ctx)),
        new Promise<typeof TIMED_OUT>(resolve => {
          timer = setTimeout(() => resolve(TIMED_OUT), timeoutMs);
        }),
      ]);
      if (result === TIMED_OUT) {
        logger.error(`[events] ${label} took longer than ${timeoutMs}ms on ${key}; not waiting for it`);
      }
    } catch (error) {
      logger.error(`[events] ${label} failed on ${key}`, error);
    } finally {
      clearTimeout(timer);
    }
  }

  function emitter(scope: EmitterScope, depth: number): EventEmitter {
    return {
      async emit(event, payload) {
        const key = eventKey(event);
        if (!event.name.startsWith(`${scope.pluginId}.`)) {
          throw new Error(`Plugin "${scope.pluginId}" can't emit ${key}: events must be named "${scope.pluginId}.*"`);
        }
        const data = event.schema.parse(payload);
        if (depth >= maxDepth) {
          logger.error(`[events] dropped ${key}: listeners nested deeper than ${maxDepth} levels`);
          return;
        }
        const targets = (byKey.get(key) ?? []).filter(t => scope.isEnabled(t.pluginId));
        await Promise.all(
          targets.map(({ pluginId, listener }) =>
            runListener(pluginId, listener, key, data, {
              session: scope.session,
              events: emitter({ ...scope, pluginId }, depth + 1),
            })
          )
        );
      },
    };
  }

  return { emitterFor: scope => emitter(scope, 0) };
}
