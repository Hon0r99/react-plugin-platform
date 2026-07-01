# Authoring a plugin

A plugin is a workspace package under `packages/` that implements the
contract defined by `@repo/plugin-contract`. The host application
(`apps/web`) never imports a specific plugin's internals — it only ever talks
to the shared `PluginManifest` shape, plus, if the plugin has server logic,
an explicitly-wired tRPC router.

Read [Architecture → The client/server split](../README.md#the-clientserver-split--the-most-important-architectural-rule)
first — it explains *why* plugins are structured the way described below.
Getting that split wrong is the single most common way to break the build.

## What a plugin is made of

```
packages/my-plugin/
  package.json          # exports map: "." (client-safe) + "./router" (server-only, optional)
  src/
    manifest.ts          # PluginManifest — nav, routes, permissions. Client-safe.
    MyPage.tsx            # the page(s) rendered for the plugin's route(s). "use client" if needed.
    router.ts             # OPTIONAL: tRPC router with DB access. Server-only.
```

A plugin needs **at minimum** a `manifest.ts` exporting a `PluginManifest`
and a React component for each route. A server router is only needed if the
plugin's UI talks to the database or does something else server-side.

## Step 1 — scaffold the package

```json
// packages/my-plugin/package.json
{
  "name": "@repo/my-plugin",
  "version": "0.0.0",
  "private": true,
  "main": "src/manifest.ts",
  "types": "src/manifest.ts",
  "exports": {
    ".": "./src/manifest.ts"
  },
  "dependencies": {
    "@repo/plugin-contract": "workspace:*",
    "@repo/ui": "workspace:*",
    "react": "catalog:"
  },
  "devDependencies": {
    "@repo/typescript-config": "workspace:*",
    "@types/react": "catalog:",
    "typescript": "catalog:"
  }
}
```

Add a `tsconfig.json` extending `@repo/typescript-config/react-library.json`
(copy from `packages/plugin-hello/tsconfig.json`).

## Step 2 — write the page component

```tsx
// packages/my-plugin/src/MyPage.tsx
"use client";

export function MyPage() {
  return <div>Hello from my-plugin</div>;
}
```

## Step 3 — write the manifest (client-safe only)

```ts
// packages/my-plugin/src/manifest.ts
import type { PluginManifest } from "@repo/plugin-contract";
import { MyPage } from "./MyPage";

export const myPlugin: PluginManifest = {
  id: "my-plugin",
  name: "My Plugin",
  version: "1.0.0",
  nav: [{ label: "My Plugin", href: "/my-plugin", order: 20 }],
  routes: [
    {
      path: "/my-plugin",
      component: MyPage,
      requiredPermissions: ["my-plugin.access"],
    },
  ],
  permissions: ["my-plugin.access"], // documents the keys this plugin defines; not auto-registered, see below
};
```

**Do not import `@repo/db`, `@repo/trpc`, or any tRPC router here.** This
file — and everything it imports — ends up in the browser bundle because
`SidebarNav.tsx` (a client component) reads `plugins[].nav` from the same
registry that resolves routes on the server. If this file (transitively)
imports something Node-only (a DB driver, `fs`, etc.), `pnpm build` fails
with a `Module not found` error for `net`/`tls`/etc.

### `PluginManifest` field reference

| Field                    | Type              | Required | Notes                                                    |
|---------------------------|-------------------|----------|-----------------------------------------------------------|
| `id`                       | `string`           | yes      | Unique. Also used as the key under which a server router (if any) is mounted in `appRouter`. |
| `name`                     | `string`           | yes      | Display name (not currently rendered anywhere, informational). |
| `version`                  | `string`           | yes      | Informational only, not enforced/compared anywhere yet.  |
| `nav`                      | `NavItem[]`        | yes      | `{ label, href, order? }`. Rendered in the sidebar, filtered by permissions. |
| `routes`                   | `PluginRoute[]`    | yes      | `{ path, component, requiredPermissions? }`. `component` must be a React component (mark it `"use client"` if it uses hooks/state). |
| `permissions`              | `Permission[]`     | no       | Documents which permission keys the plugin uses. **Not auto-registered in the DB** — see [Step 5](#step-5--register-the-plugins-permissions). |

`Permission` is a plain `string` (e.g. `"my-plugin.access"`). There's no
enum/registry enforcing uniqueness across plugins — pick a namespaced key
(`"<plugin-id>.<action>"`) to avoid collisions.

## Step 4 (optional) — add a server router

Only needed if the plugin has its own API/DB logic. Keep it in a **separate
file**, exposed via a separate `exports` subpath — never attach a router to
the `PluginManifest` object.

```json
// packages/my-plugin/package.json — add the subpath
{
  "exports": {
    ".": "./src/manifest.ts",
    "./router": "./src/router.ts"
  },
  "dependencies": {
    "@repo/trpc": "workspace:*",
    "@repo/db": "workspace:*",
    "zod": "catalog:"
  }
}
```

```ts
// packages/my-plugin/src/router.ts
import { router, withPermission } from "@repo/trpc";
import { db } from "@repo/db"; // or `prisma` — same client, both are exported
import { z } from "zod";

export const myPluginRouter = router({
  list: withPermission("my-plugin.access").query(async () => {
    return db.someModel.findMany();
  }),
});
```

`withPermission("key")` builds on `protectedProcedure` — it throws
`UNAUTHORIZED` if there's no session and `FORBIDDEN` if the session lacks the
permission. Use bare `procedure` only for genuinely public endpoints.

Wire it into the host **server-only**, in `apps/web/src/server/plugins.ts`:

```ts
import type { AnyRouter } from "@trpc/server";
import { adminRouter } from "@repo/plugin-admin-lite/router";
import { myPluginRouter } from "@repo/my-plugin/router";

export const pluginRouters: Record<string, AnyRouter> = {
  "admin-lite": adminRouter,
  "my-plugin": myPluginRouter,
};
```

That's it — `apps/web/src/server/router.ts` mounts everything in
`pluginRouters` under `appRouter`, so `my-plugin`'s procedures are reachable
at `trpc.myPlugin.list` from the client. `apps/web/src/server/plugins.ts` is
never imported by any client component, so this is where server-only plugin
code is allowed to live.

## Step 5 — register the plugin's permissions

Declaring `requiredPermissions` on a route (or listing keys under
`PluginManifest.permissions`) does not create anything in the database. If
nobody has the permission, the route/procedure is unreachable. Today,
permissions and roles are seeded in `packages/db/prisma/seed.ts` — add your
new permission key there and assign it to whichever role(s) should have it,
then re-run:

```bash
pnpm --filter @repo/db prisma db seed
```

(For an existing environment, you can also create the `Permission` row and
`RolePermission` link directly, e.g. through `prisma studio` or the
`admin-lite` plugin's role/permission management endpoints.)

## Step 6 — register the plugin with the host

Add it to the client-safe registry:

```ts
// apps/web/src/core/plugins/registry.ts
import type { PluginManifest } from "@repo/plugin-contract";
import { helloPlugin } from "@repo/plugin-hello";
import { adminLitePlugin } from "@repo/plugin-admin-lite";
import { myPlugin } from "@repo/my-plugin";

export const plugins: PluginManifest[] = [adminLitePlugin, helloPlugin, myPlugin];
```

And add `"@repo/my-plugin": "workspace:*"` to `apps/web/package.json`
dependencies, then `pnpm install`.

If the plugin has a server router, also add it to
`apps/web/src/server/plugins.ts` as shown in Step 4.

## Verifying a new plugin end-to-end

1. `pnpm install` (new workspace deps).
2. `pnpm --filter @repo/db prisma db seed` (if you added permissions).
3. `pnpm typecheck` — catches type errors, but **not** the client/server
   bundling mistake (rule below).
4. `pnpm --filter web build` — this is what actually catches a server-only
   import leaking into `manifest.ts`. If it fails with
   `Module not found: Can't resolve 'net'` (or `'tls'`, `'fs'`, etc.), you
   imported server-only code from a file on the client bundle's import
   graph — almost always `manifest.ts` importing `router.ts` directly
   instead of going through the `./router` subpath + `server/plugins.ts`.
5. `pnpm dev`, log in as a user with the new permission, confirm the nav
   item appears and the route renders. Log in as a user without it, confirm
   the nav item is hidden and the route shows the `Forbidden` page.

## Checklist (things that have already broken this repo once)

- [ ] `manifest.ts` does not import `@repo/db`, `@repo/trpc`, or any router.
- [ ] The server router (if any) lives in its own file and is exported via a
      dedicated `package.json` `exports` subpath, not attached to the
      manifest object.
- [ ] The server router is wired in `apps/web/src/server/plugins.ts`, not
      re-derived from `plugins[]` in the client-shared registry.
- [ ] Every `withPermission(...)` key used actually exists as a `Permission`
      row and is assigned to at least one `Role` (via seed or DB).
- [ ] Any `@/*`-style import inside the plugin package resolves against
      *its own* `tsconfig.json` — if in doubt, use relative imports.
- [ ] `pnpm --filter web build` passes, not just `pnpm typecheck`.
