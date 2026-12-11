# Contributing

Before shipping any change, confirm the whole workspace still typechecks and
builds — `tsc` alone does not catch the client/server bundling mistakes
described below:

```bash
pnpm typecheck
pnpm --filter web build
```

## Rules to avoid breaking the build

These are not style preferences — each one previously broke this repo.
Read them before touching plugin, router, or db code.

1. **Never import `@repo/db`, `@repo/trpc`, or any tRPC router *as a value*
   from a plugin's `manifest.ts`** (the default `.` export). That file is on
   the client bundle's import graph via `SidebarNav.tsx`. Server-only code
   goes in a separate file exposed via a `package.json` `exports` subpath
   (see [PLUGINS.md](PLUGINS.md)). A **type-only** import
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
    [`packages/plugin-habits`'s README](../packages/plugin-habits#a-real-bug-this-plugins-ui-surfaced)
    for how this was caught.
