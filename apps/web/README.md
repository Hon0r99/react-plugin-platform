# `web` — the host application

The Next.js (App Router) host for the plugin platform. It doesn't contain
feature logic itself — it resolves plugin routes, enforces permissions,
renders the shell/nav, handles auth, and exposes one tRPC endpoint that
aggregates every plugin's server router.

See the [root README](../../README.md) for the full picture (quick start,
architecture, RBAC) and [`docs/PLUGINS.md`](../../docs/PLUGINS.md) for how to
add a new plugin.

## Structure

```
src/
  app/
    (shell)/
      layout.tsx        # requires a session, renders SidebarNav + children
      page.tsx           # "/" landing page inside the shell
      [...slug]/page.tsx # resolves a plugin route by pathname, checks permissions
    login/                # sign-in page (Credentials)
    api/
      auth/[...nextauth]/route.ts  # next-auth handler
      trpc/[...trpc]/route.ts       # tRPC handler — uses appRouter + createContext
  core/
    plugins/
      registry.ts        # client-safe: the list of PluginManifest objects
      resolve.ts          # resolveRoute(pathname) — looks up a route in the registry
    auth/getSession.ts    # getServerSession(authOptions) wrapper
    rbac/Forbidden.tsx    # rendered when a session lacks a route's permissions
    shell/SidebarNav.tsx  # "use client" — builds nav from registry.ts, filtered by permissions
  server/
    router.ts             # appRouter = router(pluginRouters)
    plugins.ts              # server-only: explicit map of plugin id -> tRPC router
    context.ts               # tRPC context, loads the session server-side
```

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

## Adding a plugin to this app

1. Add the plugin package as a dependency in this `package.json`.
2. Import its manifest and add it to the array in
   `src/core/plugins/registry.ts`.
3. If it has a server router, import it (from the plugin's `./router`
   subpath) and add it to the map in `src/server/plugins.ts`.

Full details, including why the manifest and the server router must stay in
separate files: [`docs/PLUGINS.md`](../../docs/PLUGINS.md).
