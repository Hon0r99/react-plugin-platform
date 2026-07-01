# React Plugin Platform

A host application that renders and secures **plugins**, where each plugin is a
self-contained package in the monorepo. The host doesn't know about any
plugin's internals — it only knows the shared contract (`@repo/plugin-contract`)
that every plugin implements: navigation entries, routes, required
permissions, and (optionally) a server API.

## Contents

- [Stack](#stack)
- [Repository structure](#repository-structure)
- [Quick start](#quick-start)
- [Architecture](#architecture)
- [Auth & RBAC](#auth--rbac)
- [Plugins](#plugins)
- [Common scripts](#common-scripts)
- [Rules to avoid breaking the build](#rules-to-avoid-breaking-the-build)

## Stack

- **pnpm workspaces + Turborepo** — monorepo tooling
- **Next.js 16 (App Router)** — host application (`apps/web`)
- **tRPC 11** — typed API layer, one router per plugin, mounted server-side
- **Prisma 7 + PostgreSQL** — database
- **next-auth** (Credentials provider, JWT sessions) — authentication
- **Tailwind CSS v4 + Radix UI + shadcn/ui** — shared UI kit (`@repo/ui`)
- **Zod** — input validation for tRPC procedures

## Repository structure

```
apps/
  web/                     # the host application (Next.js)
    src/
      app/                 # routes: (shell)/[...slug], login, api/*
      core/
        plugins/           # registry.ts, resolve.ts — client-safe plugin wiring
        auth/, rbac/, shell/
      server/
        router.ts          # appRouter = aggregation of plugin server routers
        plugins.ts          # explicit, server-only list of plugin routers
        context.ts          # tRPC context (loads the session)

packages/
  plugin-contract/         # the contract every plugin implements (PluginManifest)
  plugin-hello/             # minimal example plugin (nav + route only)
  plugin-admin-lite/       # full example plugin (nav + route + server router)

  core-rbac/               # hasPermissions() — permission-checking utility
  auth/                    # next-auth config (authOptions), SessionUser type
  db/                      # Prisma client + schema (RBAC + NextAuth models)
  trpc/                    # tRPC primitives: router, procedure, withPermission
  ui/                      # shared component library (shadcn/ui based)
  typescript-config/       # shared tsconfig presets

docs/
  adr/                     # architecture decision records
  PLUGINS.md               # step-by-step guide to authoring a new plugin
```

Every package under `packages/*` and `apps/*` has its own `README.md` with
package-specific usage details. This document covers the system as a whole.

## Quick start

### 1. Prerequisites

- Node.js compatible with `packageManager: pnpm@10.30.1` (see root `package.json`)
- Docker (for local Postgres) — or any Postgres instance you already have

### 2. Start Postgres

```bash
docker compose up -d
```

This starts Postgres 16 on `localhost:5432` with db `plugin_platform` /
user `postgres` / password `postgres` (see `docker-compose.yml`).

### 3. Environment variables

Create `.env.local` in **both** `packages/db` and `apps/web`:

```env
# packages/db/.env.local
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/plugin_platform"
```

```env
# apps/web/.env.local
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/plugin_platform"
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="<any random string, e.g. `openssl rand -base64 32`>"
```

### 4. Install dependencies

```bash
pnpm install
```

### 5. Set up the database

```bash
pnpm --filter @repo/db prisma generate
pnpm --filter @repo/db prisma migrate dev
pnpm --filter @repo/db prisma db seed
```

Seeding creates two accounts (see [`packages/db/README.md`](packages/db/README.md)):

| Email                 | Password | Role   | Can access        |
|------------------------|----------|--------|--------------------|
| `admin@example.com`   | `admin`  | admin  | `/hello`, `/admin` |
| `viewer@example.com`  | `viewer` | viewer | `/hello`           |

### 6. Run the dev server

```bash
pnpm dev
```

Open `http://localhost:3000`, log in with one of the seeded accounts.

### Verifying your setup

Before shipping any change, confirm the whole workspace still typechecks and
builds — this monorepo has a client/server boundary that `tsc` alone will not
catch (see [Rules to avoid breaking the build](#rules-to-avoid-breaking-the-build)):

```bash
pnpm typecheck
pnpm --filter web build
```

## Architecture

### Request flow

```
apps/web/src/app/(shell)/[...slug]/page.tsx   (server component)
  └─ resolveRoute(pathname)                    → looks up route in plugins[]
  └─ getSession()                              → next-auth session (roles, permissions)
  └─ hasPermissions(session.permissions, route.requiredPermissions)
  └─ renders route.component                    (the plugin's page)
```

```
apps/web/src/app/api/trpc/[...trpc]/route.ts
  └─ createContext()  → loads session via getServerSession(authOptions)
  └─ appRouter         → apps/web/src/server/router.ts
                           = router(pluginRouters)   (apps/web/src/server/plugins.ts)
  └─ each procedure guarded by withPermission("...") from @repo/trpc
```

### The client/server split — the most important architectural rule

`apps/web/src/core/plugins/registry.ts` exports the array of `PluginManifest`
objects. This file is imported by:

- **Server code** (`[...slug]/page.tsx`) to resolve routes and permissions.
- **Client code** (`SidebarNav.tsx`, a `"use client"` component) to build the
  nav menu.

Because a single client component (`SidebarNav`) sits on this import graph,
**everything reachable from a `PluginManifest` object gets bundled for the
browser**. If a plugin's manifest pulls in `@repo/db` (which uses `pg`, which
uses Node's `net`/`tls`), the production build breaks with
`Module not found: Can't resolve 'net'`.

This is why `PluginManifest` (the default/`.` export of a plugin package) only
ever contains **client-safe** data: `id`, `name`, `version`, `nav`, `routes`
(route path + React component + required permissions), `permissions`. It must
never reference a database client, a tRPC router, or anything else that only
runs on the server.

A plugin's **server** logic (tRPC router, direct DB access) lives in a
separate file/module and is exposed through a dedicated `package.json`
`exports` subpath, e.g.:

```json
{
  "exports": {
    ".": "./src/manifest.ts",
    "./router": "./src/router.ts"
  }
}
```

The host wires it explicitly, server-only, in `apps/web/src/server/plugins.ts`
— this file is never imported by any client component:

```ts
import type { AnyRouter } from "@trpc/server";
import { adminRouter } from "@repo/plugin-admin-lite/router";

export const pluginRouters: Record<string, AnyRouter> = {
  "admin-lite": adminRouter,
};
```

`apps/web/src/server/router.ts` just aggregates that map into the root
`appRouter`. See [docs/PLUGINS.md](docs/PLUGINS.md) for the full walkthrough.

## Auth & RBAC

- **Auth**: `next-auth` with a single `Credentials` provider
  (`packages/auth/src/options.ts`), JWT session strategy, Prisma adapter.
  On sign-in, the user's roles and flattened permission keys are baked into
  the JWT and exposed on `session.userId` / `session.roles` /
  `session.permissions` (see `packages/auth/src/types.ts`).
- **RBAC model** (`packages/db/prisma/schema.prisma`): `User` → `UserRole` →
  `Role` → `RolePermission` → `Permission`. A `Permission` is just a string
  key, e.g. `"admin.access"`, `"hello.read"`.
- **Enforcement**:
  - UI routes: `hasPermissions(session.permissions, route.requiredPermissions)`
    in `[...slug]/page.tsx` (`@repo/core-rbac`).
  - Nav visibility: `SidebarNav.tsx` filters items the same way, so users
    never see links they can't open.
  - tRPC procedures: `withPermission("some.key")` from `@repo/trpc` wraps a
    `protectedProcedure` and throws `FORBIDDEN`/`UNAUTHORIZED`.
- **Permissions are not auto-registered.** Declaring `requiredPermissions` on
  a route, or listing keys in `PluginManifest.permissions`, does **not**
  create rows in the database. You must add the `Permission` (and assign it
  to a `Role`) yourself — today that happens in
  `packages/db/prisma/seed.ts`. Forgetting this step is the most common way
  to end up "locked out" of a new plugin page in local dev.

## Plugins

See **[docs/PLUGINS.md](docs/PLUGINS.md)** for the full guide: what a plugin
is made of, the `PluginManifest` contract, how to add a server router safely,
how to register a plugin, and a checklist of mistakes that have already
broken this repo once (so you don't repeat them).

Existing plugins as reference implementations:

- [`packages/plugin-hello`](packages/plugin-hello) — minimal: one nav item,
  one route, no server router.
- [`packages/plugin-admin-lite`](packages/plugin-admin-lite) — full example:
  nav + route + a real tRPC router doing DB reads/writes, wired through the
  `./router` export.

## Common scripts

Run from the repo root (delegated to each package via Turborepo):

```bash
pnpm dev         # turbo run dev        — start apps/web (Next.js dev server)
pnpm build       # turbo run build      — production build of every package
pnpm lint        # turbo run lint
pnpm typecheck   # turbo run typecheck
pnpm test        # turbo run test
```

Database (run from root, targets the `@repo/db` package):

```bash
pnpm --filter @repo/db prisma generate
pnpm --filter @repo/db prisma migrate dev --name <name>
pnpm --filter @repo/db prisma migrate deploy   # production
pnpm --filter @repo/db prisma db seed
pnpm --filter @repo/db prisma studio
```

## Rules to avoid breaking the build

These are not style preferences — each one previously broke this repo.
Read them before touching plugin, router, or db code.

1. **Never import `@repo/db`, `@repo/trpc`, or any tRPC router from a
   plugin's `manifest.ts`** (the default `.` export). That file is on the
   client bundle's import graph via `SidebarNav.tsx`. Server-only code goes
   in a separate file exposed via a `package.json` `exports` subpath (see
   [docs/PLUGINS.md](docs/PLUGINS.md)).
2. **`@repo/db` exports both `prisma` and `db`** (the same client, `db` is an
   alias). Either name works — don't assume only one is available before
   checking `packages/db/src/index.ts`.
3. **The tRPC route handler must use the real `createContext`**
   (`apps/web/src/server/context.ts`), not a stub `() => ({})`. A stub
   context makes `ctx.session` always `undefined`, so every
   `protectedProcedure`/`withPermission` silently fails with `UNAUTHORIZED`
   even for logged-in users — this bug produces no build error, only a
   runtime one, so it's easy to miss.
4. **Shared packages (`@repo/ui`, and any future shared package) must use
   relative imports internally, never a `@/*` alias.** A `@/*` alias inside
   `packages/ui/src/**` resolves against *the consuming app's* `tsconfig`
   (e.g. `apps/web`), not the package's own `tsconfig.json` — it works in
   the editor (which uses `packages/ui/tsconfig.json`) but fails at build
   time as soon as another app consumes the package.
5. **After changing `prisma/schema.prisma`, run `prisma generate` before
   typechecking/building.** Stale generated types are a common source of
   confusing `tsc` errors that have nothing to do with your actual change.
6. **After adding/changing a workspace dependency in any `package.json`,
   run `pnpm install`** (updates `pnpm-lock.yaml`). `pnpm install
   --frozen-lockfile` (used in CI) fails otherwise.
7. **`pnpm typecheck` is not enough to catch bundling issues** (rule #1 and
   #4 above are build-time/webpack issues, not type errors). Before
   considering a plugin or infra change done, also run
   `pnpm --filter web build`.
