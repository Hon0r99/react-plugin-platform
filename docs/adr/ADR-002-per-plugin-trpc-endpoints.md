# ADR-002: One tRPC endpoint + typed client per plugin, not a merged `appRouter`

## Status
Accepted. Supersedes the "mount every plugin router into one root `appRouter`"
approach described in [ADR-001](ADR-001-trpc.md). Point 3 of the decision
(one host route file per plugin) is superseded by
[ADR-003](ADR-003-single-dynamic-trpc-route.md): the per-plugin endpoints
and clients stay, but one dynamic route now serves all of them.

## Context
ADR-001 established that each plugin owns its tRPC router, mounted into a
single root `appRouter` in `apps/web`. That was implemented as a
`pluginRouters: Record<string, AnyRouter>` map in
`apps/web/src/server/plugins.ts`, aggregated by
`apps/web/src/server/router.ts`, served at one `/api/trpc` endpoint.

While building the first real plugin UI (`plugin-admin-lite`'s admin panel),
we needed a **typed** tRPC React client inside the plugin package itself —
the plugin owns its pages, so it should own the hooks those pages call.
`createTRPCReact<TRouter>()` needs a concrete router type to generate typed
hooks. The only type that matches the merged endpoint's actual shape is the
host's `AppRouter` (`typeof appRouter`, defined in `apps/web`).

Importing `AppRouter` into a plugin package — even as a type-only import —
requires `apps/web` to be resolvable from the plugin's TypeScript program,
which in a pnpm workspace means adding `apps/web` as a dependency of the
plugin. But `apps/web` already depends on the plugin (to render its pages).
That's a circular workspace dependency. Turborepo's task graph
(`build: { dependsOn: ["^build"] }`) cannot order a cycle, and it violates
the plugin architecture's own premise: a plugin package should be
independently meaningful, not reach into the host that consumes it.

## Decision
Each plugin that needs a server API owns three things, fully self-contained:
1. `router.ts` (server-only) — the tRPC router, e.g. `AdminRouter`.
2. `client.ts` (client-safe) — `createTRPCReact<AdminRouter>()`, built from a
   **type-only** import of the router (erased at compile time, so `router.ts`'s
   runtime code — and `@repo/db` with it — never reaches the client bundle).
3. Its own Next.js route file in the host,
   `apps/web/src/app/api/trpc/<plugin-id>/[...trpc]/route.ts`, mounting the
   router directly at a matching URL (`/api/trpc/<plugin-id>`).

There is no merged `appRouter`. `apps/web/src/server/router.ts` and
`apps/web/src/server/plugins.ts` were deleted.

## Reasons
- No circular dependency: the plugin never references `apps/web`, in types
  or otherwise.
- The plugin's client hooks are fully typed without any coupling beyond a
  single string (the URL segment, which must match between the plugin's
  `httpBatchLink({ url })` and the host's route folder name).
- Each plugin's procedure paths can't collide with another plugin's — no
  need for a namespace key convention that both host and plugin must keep in
  sync.
- A plugin package genuinely stands on its own: given `router.ts`,
  `client.ts`, and one thin host route file, it is a complete, working
  vertical slice.

## Alternatives Considered
- **Merged `appRouter`, plugin types it directly** — rejected: circular
  workspace dependency (see Context).
- **Merged `appRouter`, plugin builds its own namespaced wrapper type**
  (`router({ "admin-lite": adminRouter })`) to match the host's mount key —
  works, but requires the plugin and host to independently agree on and
  hardcode the same namespace string in two places, and produces a less
  useful type error if they drift (a silently-wrong path instead of a
  compile error). Also still implies one endpoint serving every plugin,
  which isn't a requirement we actually have.
- **Host injects a typed client into the plugin's component via props /
  React context** — would keep the manifest's `component: ComponentType`
  contract too generic (host would need to special-case which client to
  inject per plugin), defeating the point of a uniform `PluginManifest`
  contract.

## Consequences
- One extra small route file per plugin with a server API (~10 lines,
  copy-paste-and-rename from `admin-lite`'s).
- No built-in request batching *across* plugins (each plugin's
  `httpBatchLink` only batches that plugin's own calls). Acceptable: plugins
  are independent features: there was no cross-plugin batching need to begin
  with.
- `packages/trpc`'s base `t` instance now configures the `superjson`
  transformer once, inherited by every plugin's router — this was added
  alongside this change so `Date` fields (e.g. `User.createdAt`) survive the
  wire as real `Date` objects on the client.
