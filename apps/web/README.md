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
      trpc/<plugin-id>/[...trpc]/route.ts  # one per plugin with a server router:
                                           # admin-lite, announcements, habits, journal,
                                           # pomodoro, profile, tasks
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
    context.ts             # tRPC context, loads the session server-side — shared by every plugin's route
scripts/
  check-api-routes.mjs     # consistency check, see below
```

There is no merged `appRouter`: each plugin with a server API gets its own
`api/trpc/<plugin-id>/[...trpc]/route.ts` file mounting that plugin's router
directly, and its own typed client (`@repo/plugin-x/client`). See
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

Cross-checks `src/core/plugins/registry.ts`, each
`packages/plugin-*/package.json`'s `./router` export, the
`src/app/api/trpc/<id>` folders, the `endpoint:` string in each
`route.ts`, and the `httpBatchLink({ url })` in each plugin's client.
Fails if a plugin with a router has no route file, or a URL doesn't match
(ROADMAP.md P11). Runs in CI; run it locally after adding a plugin.

## Adding a plugin to this app

1. Add the plugin package as a dependency in this `package.json`.
2. Import its manifest and add it to the array in
   `src/core/plugins/registry.ts`.
3. If it has a server router, add a thin
   `src/app/api/trpc/<plugin-id>/[...trpc]/route.ts` mounting it (copy
   `admin-lite`'s route file and swap the router/plugin id).
4. Run `pnpm --filter web run check-api-routes` to confirm the wiring.

Full details, including why the manifest and the server router must stay in
separate files: [`docs/PLUGINS.md`](../../docs/PLUGINS.md).
