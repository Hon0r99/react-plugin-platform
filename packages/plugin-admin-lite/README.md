# `@repo/plugin-admin-lite`

Reference plugin with a full admin panel: manages users, roles and
permissions, and switches plugins on/off (Plugins tab, ROADMAP E3 /
ADR-004) through a self-contained tRPC router + client, backed by
`@repo/db`. Use this as the reference when your plugin needs its own
database-backed logic — see [`docs/PLUGINS.md`](../../docs/PLUGINS.md) for
the general authoring guide.

## Structure

```
src/
  manifest.ts    # PluginManifest — nav + route. Client-safe, no db/tRPC value imports.
  router.ts       # createAdminRouter(catalog): users / roles / permissions / plugins. Server-only.
  client.ts       # Typed tRPC React client for router.ts. Client-safe (type-only router import).
  hooks/
    useHasPermission.ts   # session-permission check, mirrors @repo/core-rbac's hasPermissions
  AdminPage.tsx    # /admin route: sets up QueryClient + trpc.Provider, renders the tabs
  components/
    UsersTab.tsx        # user table, create user, assign/remove roles, reset password
    RolesTab.tsx         # role table, create/edit/delete, manage a role's permissions
    PermissionsTab.tsx   # permission table, create/edit/delete
    PluginsTab.tsx       # enable/disable plugins, restrict them to roles
```

`package.json` exposes three entry points:

```json
{
  "exports": {
    ".": "./src/manifest.ts",
    "./router": "./src/router.ts",
    "./client": "./src/client.ts"
  }
}
```

- `.` (`@repo/plugin-admin-lite`) — what `apps/web/src/core/plugins/registry.ts`
  imports. Must stay client-safe.
- `./router` (`@repo/plugin-admin-lite/router`) — imported as a **value**
  only from `apps/web/src/server/routers.ts`, the host's server-only
  router registry (served by the single dynamic tRPC route, ADR-003).
- `./client` (`@repo/plugin-admin-lite/client`) — imported by `AdminPage.tsx`
  and the `*Tab.tsx` components. It imports `router.ts`'s `AdminRouter`
  **type only**, so `@repo/db` never reaches the browser bundle.

There is no merged host-side `appRouter` — this plugin's API is served at
its own endpoint, `/api/trpc/admin-lite`, and consumed by its own
`createTRPCReact<AdminRouter>()` client. See
[Architecture → why each plugin gets its own endpoint](../../README.md#why-each-plugin-gets-its-own-trpc-endpoint-and-client-not-one-merged-approuter).

## Server router (`adminRouter`)

Three sub-routers, each procedure guarded with `withPermission(...)`:

- `users` — `list`, `get`, `create`, `assignRole`, `removeRole`,
  `resetPassword` (requires `admin.access` for reads, `admin.users.manage`
  for mutations). `removeRole` refuses to let a user remove their own
  `admin` role. `list` is paginated: `{ page }` in (1-indexed, optional, default 1), `{ items, totalCount,
  page, pageSize }` out, `pageSize` 20 (ROADMAP.md P17);
  `UsersTab` has Prev/Next controls. Passwords are hashed with
  `BCRYPT_COST` from `@repo/db`.
- `roles` — `list`, `create`, `update`, `delete`, `assignPermission`,
  `removePermission` (requires `admin.access` / `admin.roles.manage`).
  `delete` refuses to delete a role that still has users assigned.
- `permissions` — `list`, `create`, `update`, `delete` (requires
  `admin.access` / `admin.permissions.manage`).

## UI (`/admin`)

Three tabs — Users, Roles, Permissions — each a table plus dialogs for the
mutations above. Mutation buttons/dialogs are hidden (not just
disabled-on-submit) unless the current session has the matching `*.manage`
permission, via `useHasPermission` — this is a UX convenience only, the real
enforcement is server-side in `router.ts`. Destructive actions (delete role,
delete permission) go through a confirmation `AlertDialog`.

`AdminPage.tsx` creates its own `QueryClient` and `trpc.Provider` locally —
no changes to `apps/web/src/app/providers.tsx` are needed to add or remove
this plugin.

## Permissions used

`admin.access`, `admin.users.manage`, `admin.roles.manage`,
`admin.permissions.manage` — all seeded in `packages/db/prisma/seed.ts` and
assigned to the `admin` role. If you add a feature gated by a new key, run
`pnpm --filter @repo/db run sync-permissions` to create the `Permission`
row, then assign it to a role here in the panel or in the seed (see
[`docs/PLUGINS.md`](../../docs/PLUGINS.md#step-5--register-the-plugins-permissions)).

Role/permission changes made here apply to affected users on their next
request — sessions re-read permissions from the DB (ROADMAP.md P5).

## Tests

```bash
pnpm --filter @repo/plugin-admin-lite test
```

`router.test.ts` currently covers `users.list` pagination only.

## Registration

Registered in `apps/web/src/core/plugins/registry.ts` (client-safe
manifest), `apps/web/src/server/routers.ts`
(server router), plus `"@repo/plugin-admin-lite": "workspace:*"` in
`apps/web/package.json`.

## Plugins tab and `createAdminRouter`

admin-lite can't import the host's plugin registry (a plugin never depends
on `apps/web`), so its router is a factory: the host calls
`createAdminRouter(plugins.map(toCatalogEntry))` in
`apps/web/src/server/routers.ts`. `plugins.list` needs `admin.access`;
`plugins.update` needs `admin.plugins.manage`. The manifest sets
`alwaysEnabled: true`, so admin-lite itself can't be switched off from its
own tab. Deleting a role that a plugin is restricted to is refused, so a
plugin never silently opens up to everyone.
