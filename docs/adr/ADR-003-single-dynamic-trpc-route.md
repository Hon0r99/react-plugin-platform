# ADR-003: One dynamic tRPC route for all plugins, keyed by manifest id

## Status
Accepted. Supersedes point 3 of [ADR-002](ADR-002-per-plugin-trpc-endpoints.md)'s
decision (one host route file per plugin). Everything else in ADR-002 stands:
each plugin still owns its own router, its own typed client, and its own
URL (`/api/trpc/<plugin-id>`); there is still no merged `appRouter`.

## Context
Under ADR-002, every plugin with a server router needed a host file
`apps/web/src/app/api/trpc/<plugin-id>/[...trpc]/route.ts`. With seven such
plugins that meant seven near-identical files, and the string
`"/api/trpc/<plugin-id>"` written by hand in three places: the folder name,
the route's `endpoint:` option, and the plugin's `httpBatchLink({ url })`.
Nothing typechecked any of them against the manifest `id`. ROADMAP.md P11
added `check-api-routes`, a regex-based script, to catch the drift after the
fact.

Separately, the plugin generator (ROADMAP E1) needs adding a plugin to
touch as few host files as possible, and in a shape that's easy to patch
mechanically.

## Decision
1. **One route.** `apps/web/src/app/api/trpc/[plugin]/[...trpc]/route.ts`
   reads `params.plugin`, looks the router up in a server-only registry,
   and hands the request to `fetchRequestHandler` with
   `endpoint: pluginTrpcUrl(plugin)`. An unknown id returns a JSON 404.
2. **Server-only router registry.** `apps/web/src/server/routers.ts` lists
   `[manifest, router]` pairs, one per line, and builds a
   `Map<id, router>` from `manifest.id`. The URL key is the manifest's own
   `id`, never a second copy of the string. A `Map` (not a plain object) so
   segments like `__proto__` or `toString` can't resolve to anything.
   Duplicate ids throw at startup.
3. **One id constant per plugin.** Each plugin has `src/id.ts` exporting
   `PLUGIN_ID`, used by both its manifest (`id: PLUGIN_ID`) and its client
   (`httpBatchLink({ url: pluginTrpcUrl(PLUGIN_ID) })`).
   `pluginTrpcUrl()` lives in `@repo/plugin-contract`, not `@repo/trpc`,
   because it's needed in client code and `@repo/trpc` is server-side.
4. **`check-api-routes` shrinks** to what types can't express: every
   registered plugin exporting `./router` has a `routers.ts` entry (and vice
   versa), each entry pairs a manifest with the router from the *same*
   package, no plugin hardcodes `"/api/trpc/..."`, and no static folder sits
   next to `[plugin]` (it would shadow the dynamic route for that id).

## Reasons
- A whole class of bugs (P11) goes away instead of being detected: there's
  no folder name or `endpoint:` string left to mistype.
- Adding a plugin router is one import pair and one line in `routers.ts`,
  which the generator can append reliably.
- The one remaining string (the id) has a single source per plugin.

## Alternatives Considered
- **Keep per-plugin files, generate them** — removes the typing, keeps the
  file count and the drift surface; the check script stays complex.
- **Put the router on the manifest** — the manifest is client-safe by
  contract (ADR-002, README "client/server split"); attaching the router
  would drag `@repo/db` into the browser bundle.
- **Plain object instead of `Map`** — needs `Object.hasOwn` guards on every
  lookup to stay safe against prototype keys; a `Map` is safe by default.

## Consequences
- Every plugin router now shares one route module: a runtime error while
  *loading* `routers.ts` (e.g. a plugin's router module throwing at import)
  breaks every plugin's API, not just that one. Before, it broke one route.
  Acceptable: such an error also fails `next build`, so it can't ship.
- Static folders under `api/trpc/` are now forbidden (enforced by
  `check-api-routes`), because Next.js would prefer them over `[plugin]`.
- Paves the way for ROADMAP E3 (runtime enable/disable): the route is the
  one place to refuse calls to a disabled plugin.
