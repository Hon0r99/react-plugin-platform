# `@repo/plugin-admin-lite`

Reference plugin with a server API: manages users, roles and permissions
through a tRPC router backed by `@repo/db`. Use this as the reference when
your plugin needs its own database-backed logic — see
[`docs/PLUGINS.md`](../../docs/PLUGINS.md) for the full authoring guide.

## Structure

```
src/
  manifest.ts   # PluginManifest — nav + route. Client-safe, no db/tRPC imports.
  AdminPage.tsx  # the page rendered at /admin
  router.ts      # tRPC router (users / roles / permissions). Server-only.
```

`package.json` exposes two entry points:

```json
{
  "exports": {
    ".": "./src/manifest.ts",
    "./router": "./src/router.ts"
  }
}
```

`.` (the default import, `@repo/plugin-admin-lite`) is what
`apps/web/src/core/plugins/registry.ts` imports — it must stay client-safe.
`./router` (`@repo/plugin-admin-lite/router`) is imported **only** from
`apps/web/src/server/plugins.ts`, a server-only file. **`manifest.ts` never
imports `router.ts`** — that's what keeps `@repo/db` (and the `pg` driver,
which uses Node's `net`/`tls`) out of the browser bundle. See
[Architecture → the client/server split](../../README.md#the-clientserver-split--the-most-important-architectural-rule)
for why this matters.

## Server router (`adminRouter`)

Three sub-routers, each procedure guarded with `withPermission(...)`:

- `users` — `list`, `get`, `assignRole`, `removeRole`, `resetPassword`
  (requires `admin.access` for reads, `admin.users.manage` for mutations)
- `roles` — `list`, `create`, `update`, `delete`, `assignPermission`,
  `removePermission` (requires `admin.access` / `admin.roles.manage`)
- `permissions` — `list`, `create`, `update`, `delete` (requires
  `admin.access` / `admin.permissions.manage`)

Mounted in `apps/web/src/server/plugins.ts` under the key `"admin-lite"`, so
procedures are reachable as `trpc.adminLite.users.list` etc. from the
client — once a tRPC client is wired up in `apps/web` (not yet present, see
`packages/trpc/README.md`).

## Permissions used

`admin.access`, `admin.users.manage`, `admin.roles.manage`,
`admin.permissions.manage` — seeded (partially: only `admin.access` today)
in `packages/db/prisma/seed.ts` and assigned to the `admin` role. If you add
a feature gated by a new key, add it to the seed too.

## Registration

Registered in `apps/web/src/core/plugins/registry.ts` (client-safe manifest)
**and** `apps/web/src/server/plugins.ts` (server router), plus
`"@repo/plugin-admin-lite": "workspace:*"` in `apps/web/package.json`.
