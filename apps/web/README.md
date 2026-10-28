# `web` — the host application

The Next.js (App Router) host for the plugin platform. It doesn't contain
feature logic itself — it resolves plugin routes, enforces permissions,
renders the shell/nav, handles auth, and mounts each plugin's tRPC router at
its own dedicated API endpoint.

See the [root README](../../README.md) for the full picture (quick start,
architecture, RBAC) and [`docs/PLUGINS.md`](../../docs/PLUGINS.md) for how to
add a new plugin.

## Structure

```
src/
  app/
    (shell)/
      layout.tsx        # requires a session, renders SidebarNav + children
      page.tsx           # "/" dashboard — renders every plugin's registered widgets
      [...slug]/page.tsx # resolves a plugin route by pathname, checks permissions
    login/                # sign-in page (Credentials)
    api/
      auth/[...nextauth]/route.ts        # next-auth handler
      trpc/[plugin]/[...trpc]/route.ts   # ONE route for every plugin's tRPC API:
                                          # dispatches on the plugin id (ADR-003)
  core/
    plugins/
      registry.ts        # client-safe: the list of PluginManifest objects
      resolve.ts          # resolveRoute(pathname) — segment-by-segment match, extracts :params
    auth/getSession.ts    # getServerSession(authOptions) wrapper
    rbac/Forbidden.tsx    # rendered when a session lacks a route's permissions
    shell/SidebarNav.tsx  # "use client" — builds nav from registry.ts, filtered by permissions
    shell/PluginRouteErrorBoundary.tsx  # a crashing plugin page shows a fallback, not a 500
    shell/WidgetErrorBoundary.tsx       # same, per dashboard widget (ROADMAP.md P10)
  server/
    context.ts             # tRPC context, loads the session server-side — shared by every plugin router
    routers.ts             # server-only: [manifest, router] pairs → Map<plugin id, router>
scripts/
  check-api-routes.mjs     # consistency check, see below
```

There is no merged `appRouter`: each plugin with a server API keeps its own
router, its own endpoint (`/api/trpc/<plugin-id>`) and its own typed client
(`@repo/plugin-x/client`). One dynamic route,
`api/trpc/[plugin]/[...trpc]/route.ts`, serves all of those endpoints by
looking the router up in `src/server/routers.ts`
([ADR-003](../../docs/adr/ADR-003-single-dynamic-trpc-route.md)); an
unknown plugin id gets a JSON 404. See
[root README → why each plugin gets its own endpoint](../../README.md#why-each-plugin-gets-its-own-trpc-endpoint-and-client-not-one-merged-approuter).

## Local development

From the repo root:
```bash
docker compose up -d
pnpm install
pnpm --filter @repo/db prisma generate
pnpm --filter @repo/db prisma migrate dev
pnpm --filter @repo/db prisma db seed
pnpm dev
```

Requires `apps/web/.env.local` with `DATABASE_URL`, `NEXTAUTH_URL`,
`NEXTAUTH_SECRET` — see the root README's
[Quick start](../../README.md#quick-start).

## `check-api-routes`

```bash
pnpm --filter web run check-api-routes
```

Static checks for what the types can't express (ROADMAP.md P11, ADR-003).
Fails if:

- a plugin registered in `src/core/plugins/registry.ts` exports `./router`
  but has no entry in `src/server/routers.ts`, or `routers.ts` mounts a
  plugin that isn't registered or has no router;
- a `routers.ts` entry pairs one package's manifest with another package's
  router;
- a plugin's source hardcodes `"/api/trpc/..."` instead of
  `pluginTrpcUrl(PLUGIN_ID)`;
- any folder other than `[plugin]` exists under `src/app/api/trpc/` (it
  would shadow the dynamic route).

Runs in CI; run it locally after adding a plugin.

## Adding a plugin to this app

Use `pnpm gen plugin` from the repo root: it does all of the steps below.
By hand:

1. Add the plugin package as a dependency in this `package.json`.
2. Import its manifest and add it to the array in
   `src/core/plugins/registry.ts`.
3. If it has a server router, import its manifest and router in
   `src/server/routers.ts` and add one `[fooPlugin, fooRouter],` line to
   `entries`. No route file is needed.
4. Run `pnpm --filter web run check-api-routes` to confirm the wiring.

Full details, including why the manifest and the server router must stay in
separate files: [`docs/PLUGINS.md`](../../docs/PLUGINS.md).
