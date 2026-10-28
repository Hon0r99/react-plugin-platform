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
- [Tests & CI](#tests--ci)
- [Rules to avoid breaking the build](#rules-to-avoid-breaking-the-build)

See also **[ROADMAP.md](ROADMAP.md)** — candidate plugins to build next and
a categorized list of the project's known problems.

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
      app/                 # routes: (shell)/page.tsx (dashboard), (shell)/[...slug], login, api/*
      core/
        plugins/           # registry.ts, resolve.ts, access.ts — client-safe plugin wiring
        auth/, rbac/        # getSession(), <Forbidden />
        shell/              # SidebarNav, PluginRouteErrorBoundary, WidgetErrorBoundary
      server/
        context.ts          # tRPC context (loads the session) — shared by every plugin router
        routers.ts          # server-only registry: [manifest, router] pairs, keyed by manifest id
        pluginState.ts      # which plugins are enabled for the current user (ADR-004)
        events.ts           # the plugin event bus: which plugins listen to which events (ADR-005)
      instrumentation.ts    # server start: checks dependsOn and slots, refuses to start if broken (ADR-005)
      app/(shell)/settings/ # host-rendered settings form for every plugin with a schema (ADR-004)
      app/api/trpc/
        [plugin]/[...trpc]/route.ts   # ONE route for every plugin's tRPC API (ADR-003)
    scripts/
      check-api-routes.mjs  # CI check: registry.ts and server/routers.ts agree

packages/
  plugin-contract/         # the contract every plugin implements (PluginManifest)
  plugin-hello/             # minimal example plugin (nav + route only)
  plugin-admin-lite/       # full example plugin: permission-gated CRUD (nav + route + server router)
  plugin-profile/           # example plugin: any-authenticated-user self-service (nav + route + server router)
  plugin-tasks/              # example plugin: private per-user data with its own Prisma model
  plugin-habits/              # example plugin: one-to-many child entity + server-computed aggregates
  plugin-pomodoro/             # example plugin: server-anchored live timer instead of forms
  plugin-announcements/        # example plugin: shared data, read for everyone / write by permission
  plugin-journal/              # example plugin: dynamic route segment (/journal/:date)

  core-rbac/               # hasPermissions() — permission-checking utility
  core-plugins/            # server-only plugin runtime state: enabled/disabled, stored settings
  auth/                    # next-auth config (authOptions), SessionUser type
  db/                      # Prisma client + schema (users, RBAC, plugin models), seed, sync-permissions
  trpc/                    # tRPC primitives: router, procedure, withPermission
  ui/                      # shared component library (shadcn/ui based)
  typescript-config/       # shared tsconfig presets
  eslint-config/           # shared ESLint presets (base, react) for packages

docs/
  adr/                     # architecture decision records
  PLUGINS.md               # step-by-step guide to authoring a new plugin

turbo/generators/          # `pnpm gen plugin` — plugin scaffolder (config.ts + templates/)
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

| Email                 | Password | Role   | Permission-gated pages |
|------------------------|----------|--------|-------------------------|
| `admin@example.com`   | `admin`  | admin  | `/hello`, `/admin`, writing announcements |
| `viewer@example.com`  | `viewer` | viewer | `/hello`                |

In addition, `/` (dashboard), `/tasks`, `/habits`, `/pomodoro`, `/journal`
and `/profile` are available to **any** authenticated user — those plugins
gate nothing by permission; their data is strictly private per user
instead. `/announcements` is readable by everyone; only `admin` can post.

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

> `pnpm typecheck`, `pnpm lint` and `pnpm test` all run in every package
> (UI components and the host app have no tests yet — see
> [Tests & CI](#tests--ci)). CI (`.github/workflows/ci.yml`) runs typecheck + test + lint + the web
> build on every push/PR.

## Architecture

### Request flow

```
apps/web/src/app/(shell)/[...slug]/page.tsx   (server component)
  └─ resolveRoute(pathname)                    → looks up route in plugins[]
  └─ getSession()                              → next-auth session (roles, permissions)
  └─ getEnabledPlugins(session.roles)          → <PluginDisabled /> if switched off (ADR-004)
  └─ hasPermissions(session.permissions, route.requiredPermissions)
  └─ slotContentsFor(plugin, enabled, perms)   → other plugins' contributions to its slots (ADR-005)
  └─ renders <SlotProvider><route.component params={...} /></SlotProvider>
     (the plugin's page, inside PluginRouteErrorBoundary)
```

`resolveRoute()` matches segment by segment, so a route path may contain
`:name` segments (e.g. `/journal/:date`); their values are passed to the
component as `params` (ROADMAP.md P9, see `plugin-journal`). A crashing
plugin page renders a fallback instead of taking down the shell (P10).

```
apps/web/src/app/(shell)/page.tsx   ("/" — the dashboard, a server component)
  └─ getEnabledPlugins(roles).flatMap(p => p.widgets ?? [])   → widgets of enabled plugins
  └─ hasPermissions(session.permissions, widget.requiredPermissions)
  └─ renders <widget.component /> for each one that passes, sorted by `order`,
     each inside its own WidgetErrorBoundary (one broken widget doesn't break `/`)
```

Same idea as `nav`, one level up: a plugin optionally lists `widgets` on its
manifest; the host collects and renders them, permission-filtered, on `/`.
Nothing plugin-specific lives in the host — adding a widget to a new plugin
requires no host changes beyond the one-time registry entry every plugin
already needs. See [docs/PLUGINS.md → Step 7](docs/PLUGINS.md#step-7-optional--contribute-a-dashboard-widget).

```
POST /api/trpc/admin-lite/users.list
  └─ apps/web/src/app/api/trpc/[plugin]/[...trpc]/route.ts   (plugin = "admin-lite")
  └─ pluginRouters.get("admin-lite") → adminRouter (server/routers.ts; unknown id → 404)
  └─ createContext()  → loads session via getServerSession(authOptions)
  └─ plugin disabled for this user? → every call fails with FORBIDDEN (ADR-004)
  └─ ctx.events = emitter bound to this plugin and user (server/events.ts, ADR-005)
  └─ each procedure guarded by withPermission("...") from @repo/trpc
```

Each plugin with a server API gets its **own** router and its **own**
endpoint (`/api/trpc/<plugin-id>`) — there is no single merged `appRouter`
(see below for why). All those endpoints are served by **one** dynamic
route file that dispatches on the plugin id
([ADR-003](docs/adr/ADR-003-single-dynamic-trpc-route.md)).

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
    "./router": "./src/router.ts",
    "./client": "./src/client.ts"
  }
}
```

`router.ts` is imported, as a **value**, only from the server-only router
registry (`apps/web/src/server/routers.ts`) — never from `manifest.ts`,
never from anything a client component touches.

### Why each plugin gets its own tRPC endpoint and client (not one merged `appRouter`)

A plugin package must not depend on `apps/web` — that would be a circular
workspace dependency (`apps/web` already depends on the plugin) and
Turborepo's task graph would refuse to build it. That constraint rules out
the seemingly obvious design of "one root `appRouter` type, imported by both
the host and every plugin's client." Instead, each plugin that has a server
router owns a fully self-contained tRPC client, typed against **its own**
router only:

```ts
// packages/plugin-admin-lite/src/client.ts
import { createTRPCReact } from "@trpc/react-query";
import type { AdminRouter } from "./router"; // type-only — erased, no bundle leak

export const trpc = createTRPCReact<AdminRouter>();
```

The plugin's page component (`AdminPage.tsx`) creates its own `QueryClient`
and `trpc.Provider`, pointed at its own endpoint. The id comes from the
plugin's `src/id.ts`, the same constant its manifest uses:

```ts
httpBatchLink({ url: pluginTrpcUrl(PLUGIN_ID), transformer: superjson }) // "/api/trpc/admin-lite"
```

And the host registers that same router, unmodified, under the manifest's
id; the single dynamic route serves it at the matching URL:

```ts
// apps/web/src/server/routers.ts
import { adminLitePlugin } from "@repo/plugin-admin-lite";
import { createAdminRouter } from "@repo/plugin-admin-lite/router";
// admin-lite's router is built with the plugin catalog it manages (ADR-004)
const adminRouter = createAdminRouter(plugins.map(toCatalogEntry));
const entries: [PluginManifest, AnyRouter][] = [
  [adminLitePlugin, adminRouter],
  // ...
];
```

The only coupling between host and plugin is the plugin id, defined once
in the plugin — no shared merged type, no risk of one plugin's routes
colliding with another's, and the plugin package works as a fully
independent unit. See [docs/PLUGINS.md](docs/PLUGINS.md) for the full,
step-by-step version of this recipe.

## Auth & RBAC

- **Auth**: `next-auth` with a single `Credentials` provider
  (`packages/auth/src/options.ts`), JWT session strategy, no adapter
  (ROADMAP.md P8). The user's roles and flattened permission keys are
  exposed on `session.userId` / `session.roles` / `session.permissions`
  (see `packages/auth/src/types.ts`). They are **re-read from the DB on
  every request** (ROADMAP.md P5), so a revoked role takes effect
  immediately, without logging out.
- **Login rate limit**: 5 failed attempts for one email lock it for 1
  minute (in-memory, ROADMAP.md P6). Details in
  [`packages/auth/README.md`](packages/auth/README.md).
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
- **Permission rows are created by a script, roles are assigned by hand.**
  Declaring `requiredPermissions` on a route or calling
  `withPermission("key")` does not create anything in the database by
  itself. Run `pnpm --filter @repo/db run sync-permissions` to upsert a
  `Permission` row for every key found in plugin sources (ROADMAP.md P14),
  then assign it to a `Role` in the Admin panel or in
  `packages/db/prisma/seed.ts`. Forgetting either step is the most common
  way to end up "locked out" of a new plugin page in local dev.

## Plugins

**Fastest way to start a plugin:**

```bash
pnpm gen plugin
```

It asks for an id, a display name, whether you want a server router and a
dashboard widget, and an optional permission key. Then it creates
`packages/plugin-<id>` (manifest, page, `id.ts`, and optionally a router
with a passing test, a typed client, a provider and a widget) and wires it
into the host: `registry.ts`, `server/routers.ts`, `apps/web/package.json`,
and `pnpm install`. Generator source: `turbo/generators/` (`turbo gen`,
Plop under the hood). For scripts/CI, pass the answers in order:
`pnpm gen plugin --args <id> "<Name>" <router:true|false> <widget:true|false> "<permission or empty>"`.

See **[docs/PLUGINS.md](docs/PLUGINS.md)** for the full guide (what the
generator writes and why): what a plugin
is made of, the `PluginManifest` contract, how to add a server router safely,
how to register a plugin, and a checklist of mistakes that have already
broken this repo once (so you don't repeat them).

Existing plugins as reference implementations:

- [`packages/plugin-hello`](packages/plugin-hello) — minimal: one nav item,
  one route, no server router.
- [`packages/plugin-admin-lite`](packages/plugin-admin-lite) — full example:
  nav + route + a self-contained tRPC router/client pair, wired through the
  `./router` and `./client` exports. Ships a working admin panel (`/admin`)
  for managing users, roles and permissions — see its README for the exact
  procedures and permissions involved.
- [`packages/plugin-profile`](packages/plugin-profile) — same router/client
  shape as `plugin-admin-lite`, but its procedures use `protectedProcedure`
  instead of `withPermission(...)`: a self-service account page (`/profile`)
  available to any authenticated user, not gated by a specific permission.
- [`packages/plugin-tasks`](packages/plugin-tasks) — a private per-user task
  board (`/tasks`) with its own Prisma model (`Task`). Also uses
  `protectedProcedure` like `plugin-profile`, but manages a full list of
  records instead of a single "me" resource — every procedure scopes its
  query/mutation to `ownerId: ctx.session.userId` and returns `NOT_FOUND`
  (not `FORBIDDEN`) for another user's record. Also the reference
  implementation for [dashboard widgets](#request-flow) — see
  `TaskSummaryWidget.tsx`.
- [`packages/plugin-habits`](packages/plugin-habits) — a private daily habit
  tracker (`/habits`) with a one-to-many child entity (`Habit` →
  `HabitCheckin`) and server-computed aggregates (current/best streak),
  instead of a flat list like `plugin-tasks`. Its `HeatmapGrid` is also a
  different UI shape (a 12-week grid of toggle buttons, not a table or
  status columns) — see its README for a real Tailwind content-scanning bug
  its (mostly unused-elsewhere) utility classes surfaced.
- [`packages/plugin-pomodoro`](packages/plugin-pomodoro) — a private
  Pomodoro timer (`/pomodoro`), no forms or dialogs at all — just a
  server-anchored live countdown (client stores `startedAt`/`durationSec`
  from the server and recomputes `remaining` every tick, so a page refresh
  mid-session doesn't reset it) that auto-transitions between `WORK` and
  `BREAK` phases via its `complete` procedure, which re-checks the deadline
  server-side rather than trusting the client's claim that time is up.
- [`packages/plugin-announcements`](packages/plugin-announcements) —
  announcements (`/announcements`) plus a dashboard widget. The first plugin
  with **shared** data and an asymmetric permission model: `list` is open to
  any authenticated user, `create`/`update`/`delete` need
  `announcements.manage`. The page hides write controls for non-managers,
  but the router is the real gate.
- [`packages/plugin-journal`](packages/plugin-journal) — a private daily
  journal: a list page (`/journal`) and a per-date page
  (`/journal/:date`). The reference for **dynamic route segments** and for
  offset pagination (`{ page }` → `{ items, totalCount, page, pageSize }`).

## Common scripts

Run from the repo root (delegated to each package via Turborepo):

```bash
pnpm dev         # turbo run dev        — start apps/web (Next.js dev server)
pnpm build       # turbo run build      — production build of every package
pnpm lint        # turbo run lint
pnpm typecheck   # turbo run typecheck
pnpm test        # turbo run test
pnpm gen plugin  # turbo gen plugin     — scaffold a new plugin and register it (see Plugins)
```

Database (run from root, targets the `@repo/db` package):

```bash
pnpm --filter @repo/db prisma generate
pnpm --filter @repo/db prisma migrate dev --name <name>
pnpm --filter @repo/db prisma migrate deploy   # production
pnpm --filter @repo/db prisma db seed
pnpm --filter @repo/db prisma studio
pnpm --filter @repo/db run sync-permissions     # upsert Permission rows for keys used in plugins
```

Checks (also run in CI):

```bash
pnpm --filter web run check-api-routes   # every plugin ./router is mounted in server/routers.ts
```

## Tests & CI

Tests use **vitest** (version pinned in the pnpm catalog). They live next to
the code as `src/*.test.ts`. Routers are tested by mocking `@repo/db` and
calling procedures through `createCaller` with a fake session — see any
`router.test.ts` for the pattern. No test needs a running database.

```bash
pnpm test                                   # every package
pnpm --filter @repo/plugin-habits test      # one package
pnpm --filter @repo/plugin-habits exec vitest   # watch mode
```

Currently covered: `core-rbac` (`hasPermissions`), `auth` (login rate
limit), `@repo/trpc` (`protectedProcedure` / `withPermission` guards),
`plugin-contract` (settings resolution and form description),
`core-plugins` (enabled checks, settings storage), and
the routers of `admin-lite`, `announcements`, `habits` (+ streak math),
`journal`, `pomodoro`, `profile`, `tasks`. Not covered: UI components, the
host app.

**CI** — [`.github/workflows/ci.yml`](.github/workflows/ci.yml), on every
push to `main` and every pull request. Steps, in order:

1. `pnpm install --frozen-lockfile`
2. `prisma generate`
3. `pnpm typecheck`
4. `pnpm test`
5. `pnpm --filter web run check-api-routes`
6. `pnpm lint`
7. `pnpm --filter web build`

CI uses dummy `DATABASE_URL` / `NEXTAUTH_*` values; nothing connects to a
real database. To reproduce CI locally, run the same commands from the repo
root.

## Rules to avoid breaking the build

These are not style preferences — each one previously broke this repo.
Read them before touching plugin, router, or db code.

1. **Never import `@repo/db`, `@repo/trpc`, or any tRPC router *as a value*
   from a plugin's `manifest.ts`** (the default `.` export). That file is on
   the client bundle's import graph via `SidebarNav.tsx`. Server-only code
   goes in a separate file exposed via a `package.json` `exports` subpath
   (see [docs/PLUGINS.md](docs/PLUGINS.md)). A **type-only** import
   (`import type { AdminRouter } from "./router"`) is fine anywhere,
   including in a plugin's own client file — it's erased at compile time and
   never reaches a bundler.
2. **`@repo/db` exports both `prisma` and `db`** (the same client, `db` is an
   alias). Either name works — don't assume only one is available before
   checking `packages/db/src/index.ts`.
3. **A tRPC route handler must use the real `createContext`**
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
8. **A plugin must never depend on `apps/web`, not even for types.** It
   would create a circular workspace dependency (`apps/web` → plugin →
   `apps/web`) that Turborepo's `dependsOn: ["^build"]` task graph can't
   resolve. This is why each plugin owns its own tRPC client typed to its
   own router, instead of importing a shared `AppRouter` type from the host.
9. **A tRPC router/client pair needs an explicit type annotation on the
   exported client**, e.g.
   `export const trpc: ReturnType<typeof createTRPCReact<AdminRouter>> = ...`.
   Without it, `tsc` fails with `TS2742` ("cannot be named without a
   reference to ...") because `declaration: true` (set in the shared
   tsconfig) can't portably serialize the inferred type.
10. **Every plugin package's `src/` must be covered by an `@source` glob in
    `packages/ui/src/styles/globals.css`**, or Tailwind won't generate CSS
    for utility classes that no *already-scanned* file happens to use yet.
    This fails silently — no build error, no console warning, the element
    just renders at `0×0` / no radius / no color, exactly as if the
    className were misspelled. The current globs
    (`../../../../apps/**` and `../../../*/src/**`, both relative to that
    CSS file) cover `apps/web` and every `packages/*/src` by pattern, so a
    new plugin package needs no changes here — but if you ever restructure
    where plugin source lives, re-check these paths by literally `cd`-ing
    into `packages/ui/src/styles/` and running `ls <the-relative-path>`
    before trusting them. See
    [`packages/plugin-habits`'s README](packages/plugin-habits#a-real-bug-this-plugins-ui-surfaced)
    for how this was caught.
