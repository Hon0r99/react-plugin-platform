# `@repo/trpc`

Shared tRPC primitives used by the host application and by every plugin that
exposes a server router: base `router`/`procedure`, session-aware context
type, and permission-guarded procedure builders.

## Usage

Add the package to your app or plugin:
```json
{
  "dependencies": {
    "@repo/trpc": "workspace:*"
  }
}
```

```ts
import { router, procedure, protectedProcedure, withPermission } from "@repo/trpc";
import type { Context } from "@repo/trpc";
```

## API

**`router`** — tRPC's `t.router`, used to compose sub-routers.

**`procedure`** — a public (unauthenticated) procedure builder.

**`protectedProcedure`** — throws `UNAUTHORIZED` if `ctx.session` is `null`;
otherwise narrows `ctx.session` to a non-null `SessionUser`.

**`withPermission(permission: string)`** — built on top of
`protectedProcedure`; additionally throws `FORBIDDEN` if
`ctx.session.permissions` does not include the given key:
```ts
export const myRouter = router({
  list: withPermission("my-plugin.access").query(async ({ ctx }) => {
    // ctx.session is guaranteed non-null and has the permission
  }),
});
```

The base `t` instance (`packages/trpc/src/trpc.ts`) is created with the
`superjson` transformer, so `Date`/`Map`/`Set`/etc. survive the wire intact —
every router built from `router`/`procedure` here inherits it automatically.
No per-router transformer config needed.

**`Context`** — `{ session: SessionUser | null; events?: EventEmitter }`.
The session is built per-request in `apps/web/src/server/context.ts` via
`getServerSession(authOptions)`; `events` is added by the dynamic tRPC
route, bound to the plugin being called. Tests may omit `events`.

## Events (ADR-005)

```ts
import { defineEvent, defineListener } from "@repo/trpc";

export const taskCompleted = defineEvent("tasks.task.completed", 1, z.object({ taskId: z.string() }));
await ctx.events?.emit(taskCompleted, { taskId });           // in a procedure

defineListener(taskCompleted, "doSomething", async (payload, { session, events }) => {});
```

- **`defineEvent(name, version, schema)`**: `<pluginId>.<entity>.<verb>`,
  integer version ≥ 1. Listeners match on `name@version`.
- **`createEventBus(registrations, { logger, timeoutMs = 5000, maxDepth = 3 })`**:
  the host's bus. `bus.emitterFor({ pluginId, session, isEnabled })` gives
  the emitter for one call. It refuses events outside `pluginId.*`, parses
  the payload with the emitter's schema (throws) and each listener's
  (skips that listener), runs listeners concurrently, logs failures and
  timeouts, and skips listeners whose plugin `isEnabled` rejects.
- **`noopEvents`**: an emitter that drops everything.

`events.test.ts` covers each of those rules.

## Tests

```bash
pnpm --filter @repo/trpc test
```

`trpc.test.ts` builds a tiny router from these helpers and checks that
`protectedProcedure` throws `UNAUTHORIZED` without a session, and that
`withPermission` throws `UNAUTHORIZED` without a session, `FORBIDDEN`
without the exact permission (no prefix matching), and passes otherwise.

## Wiring a router into the host

This package only provides the building blocks — it does not aggregate
routers. There is no shared merged `appRouter` in this repo: each plugin
with a server router owns its own tRPC endpoint and its own typed client
(`@repo/plugin-x/client`, built with `createTRPCReact`), and the host mounts
that router at a matching URL (`/api/trpc/<plugin-id>`, served by the single
dynamic route `apps/web/src/app/api/trpc/[plugin]/[...trpc]/route.ts` — see ADR-003).
See [`docs/PLUGINS.md`](../../docs/PLUGINS.md) for the full recipe and why a
plugin can't depend on a host-owned router type.

Never call `fetchRequestHandler` with a stub `createContext: () => ({})` —
that leaves `ctx.session` always `undefined`, silently breaking every
`protectedProcedure`/`withPermission` procedure at runtime. Always pass the
real `createContext` from `apps/web/src/server/context.ts`.
