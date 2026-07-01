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

**`Context`** — `{ session: SessionUser | null }`. Built per-request in
`apps/web/src/server/context.ts` via `getServerSession(authOptions)`.

## Wiring a router into the host

This package only provides the building blocks. A plugin's router still
needs to be:
1. Exported from a **separate, server-only file** in the plugin package
   (not from its `manifest.ts` — see [`docs/PLUGINS.md`](../../docs/PLUGINS.md)).
2. Added to `apps/web/src/server/plugins.ts`, which
   `apps/web/src/server/router.ts` aggregates into the root `appRouter`.

Never call `fetchRequestHandler` with a stub `createContext: () => ({})` —
that leaves `ctx.session` always `undefined`, silently breaking every
`protectedProcedure`/`withPermission` procedure at runtime. Always pass the
real `createContext` from `apps/web/src/server/context.ts`.
