# Authoring a plugin

A plugin is a workspace package under `packages/` that implements the
contract defined by `@repo/plugin-contract`. The host application
(`apps/web`) never imports a specific plugin's internals — it only ever talks
to the shared `PluginManifest` shape, plus, if the plugin has server logic,
an explicitly-wired tRPC router.

Read [Architecture → The client/server split](../README.md#the-clientserver-split--the-most-important-architectural-rule)
first — it explains *why* plugins are structured the way described below.
Getting that split wrong is the single most common way to break the build.

## Quick start: the generator

```bash
pnpm gen plugin
```

Answers: id (kebab-case, must be unused), display name, server router?
(y/n), dashboard widget? (y/n), permission key (empty = any signed-in
user). It writes everything Steps 1–4 and 7–8 below describe, wires the
plugin into the host (Step 4c + Step 6), and runs `pnpm install`. What's
left for you: `sync-permissions` + assigning the permission to a role if
you gave one (Step 5), and the plugin's actual feature: a Prisma model,
real procedures instead of the sample `ping`, real UI.

Non-interactive form, answers in prompt order:

```bash
pnpm gen plugin --args reading-list "Reading List" true false "reading-list.access"
```

The templates live in `turbo/generators/templates/plugin/`; the prompts
and host patching in `turbo/generators/config.ts`. If you change a
convention below, change the template too.

The rest of this document is the manual recipe: what the generator does
and why each piece is shaped the way it is.

## What a plugin is made of

```
packages/my-plugin/
  package.json          # exports map: "." (client-safe) + "./router" + "./client" (server API, optional)
  src/
    id.ts                # export const PLUGIN_ID = "my-plugin" — the one copy of the id string.
    manifest.ts          # PluginManifest — nav, routes, permissions. Client-safe.
    MyPage.tsx            # the page(s) rendered for the plugin's route(s). "use client" if needed.
    router.ts             # OPTIONAL: tRPC router with DB access. Server-only.
    client.ts             # OPTIONAL: typed tRPC React client for router.ts. Client-safe.
    router.test.ts        # OPTIONAL but expected with a router: vitest tests (Step 8).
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
    "@repo/eslint-config": "workspace:*",
    "@repo/typescript-config": "workspace:*",
    "@types/react": "catalog:",
    "eslint": "catalog:",
    "typescript": "catalog:"
  },
  "scripts": {
    "lint": "eslint .",
    "typecheck": "tsc --noEmit"
  }
}
```

Add a `tsconfig.json` extending `@repo/typescript-config/react-library.json`
(copy from `packages/plugin-hello/tsconfig.json`), and an `eslint.config.mjs`
containing `export { default } from "@repo/eslint-config/react";` — without
the `lint` script `pnpm lint` (and CI) silently skips your plugin.

## Step 2 — write the page component

```tsx
// packages/my-plugin/src/MyPage.tsx
"use client";

export function MyPage() {
  return <div>Hello from my-plugin</div>;
}
```

## Step 3 — write the manifest (client-safe only)

Keep the id in its own file, so the manifest and the tRPC client (Step 4b)
read the same constant instead of two copies of a string:

```ts
// packages/my-plugin/src/id.ts
export const PLUGIN_ID = "my-plugin";
```

```ts
// packages/my-plugin/src/manifest.ts
import type { PluginManifest } from "@repo/plugin-contract";
import { MyPage } from "./MyPage";
import { PLUGIN_ID } from "./id";

export const myPlugin: PluginManifest = {
  id: PLUGIN_ID,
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
| `id`                       | `string`           | yes      | Unique. Also the URL segment of the plugin's own tRPC endpoint (`/api/trpc/<id>`, built with `pluginTrpcUrl(id)`), if it has a server router — see ADR-002 / ADR-003. Define it once as `PLUGIN_ID` in `src/id.ts`. |
| `name`                     | `string`           | yes      | Display name (not currently rendered anywhere, informational). |
| `version`                  | `string`           | yes      | Informational only, not enforced/compared anywhere yet.  |
| `nav`                      | `NavItem[]`        | yes      | `{ label, href, order? }`. Rendered in the sidebar, filtered by permissions. |
| `routes`                   | `PluginRoute[]`    | yes      | `{ path, component, requiredPermissions? }`. `component` must be a React component (mark it `"use client"` if it uses hooks/state). |
| `permissions`              | `Permission[]`     | no       | Documents which permission keys the plugin uses. Not required for the key to work (`sync-permissions` also scans `requiredPermissions` and `withPermission(...)`) — see [Step 5](#step-5--register-the-plugins-permissions). |
| `settings`                 | `z.object({...})`  | no       | Settings schema; the host renders a form for it on `/settings` and stores the values. See [Step 9](#step-9-optional--settings). |
| `alwaysEnabled`            | `boolean`          | no       | Can't be disabled or role-restricted from admin-lite's Plugins tab. Only for plugins the platform can't work without (admin-lite). |

`Permission` is a plain `string` (e.g. `"my-plugin.access"`). There's no
enum/registry enforcing uniqueness across plugins — pick a namespaced key
(`"<plugin-id>.<action>"`) to avoid collisions.

## Step 4 (optional) — add a server router and client

Only needed if the plugin has its own API/DB logic. There is **no shared
merged `appRouter`** in this repo — a plugin that needs a server API owns
three things end to end: its router, its typed client, and its own API
endpoint (`/api/trpc/<plugin-id>`, served by one shared dynamic route in the
host — no route file per plugin, see ADR-003). See
[Architecture → why each plugin gets its own endpoint](../README.md#why-each-plugin-gets-its-own-trpc-endpoint-and-client-not-one-merged-approuter)
for the reasoning (short version: a plugin can never depend on `apps/web`,
even for types, without creating a circular workspace dependency).

### 4a. The router (server-only)

```json
// packages/my-plugin/package.json — add the subpaths
{
  "exports": {
    ".": "./src/manifest.ts",
    "./router": "./src/router.ts",
    "./client": "./src/client.ts"
  },
  "dependencies": {
    "@repo/trpc": "workspace:*",
    "@repo/db": "workspace:*",
    "@trpc/server": "catalog:",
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

export type MyPluginRouter = typeof myPluginRouter;
```

`withPermission("key")` builds on `protectedProcedure` — it throws
`UNAUTHORIZED` if there's no session and `FORBIDDEN` if the session lacks the
permission. Use bare `procedure` only for genuinely public endpoints.

### 4b. The client (client-safe — type-only import of the router)

```json
{ "dependencies": { "@trpc/client": "catalog:", "@trpc/react-query": "catalog:", "@tanstack/react-query": "catalog:", "superjson": "^2.2.6" } }
```

```ts
// packages/my-plugin/src/client.ts
"use client";
import { createTRPCReact } from "@trpc/react-query";
import type { MyPluginRouter } from "./router"; // type-only — erased, no bundle leak

// The explicit type annotation is required, or `tsc` fails with TS2742.
export const trpc: ReturnType<typeof createTRPCReact<MyPluginRouter>> =
  createTRPCReact<MyPluginRouter>();
```

Use it from your page component, which owns its own `QueryClient` and
`trpc.Provider` — no changes to `apps/web/src/app/providers.tsx` needed:

```tsx
// packages/my-plugin/src/MyPage.tsx
"use client";
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import { pluginTrpcUrl } from "@repo/plugin-contract";
import { trpc } from "./client";
import { PLUGIN_ID } from "./id";

export function MyPage() {
  const [queryClient] = useState(() => new QueryClient());
  const [trpcClient] = useState(() =>
    trpc.createClient({
      // "/api/trpc/my-plugin" — never hardcode it; check-api-routes fails on a literal.
      links: [httpBatchLink({ url: pluginTrpcUrl(PLUGIN_ID), transformer: superjson })],
    })
  );

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <MyPageInner />
      </QueryClientProvider>
    </trpc.Provider>
  );
}

function MyPageInner() {
  const { data } = trpc.list.useQuery();
  // ...
}
```

### 4c. Mount the router in the host (server-only, one line)

There is no per-plugin route file. The host's single dynamic route
(`apps/web/src/app/api/trpc/[plugin]/[...trpc]/route.ts`) looks routers up
by manifest id in a server-only registry. Add your plugin there:

```ts
// apps/web/src/server/routers.ts
import { myPlugin } from "@repo/my-plugin";
import { myPluginRouter } from "@repo/my-plugin/router";

const entries: [PluginManifest, AnyRouter][] = [
  // ...
  [myPlugin, myPluginRouter], // one entry per line — check-api-routes parses this
];
```

The key is `myPlugin.id`, so it can't drift from the URL your client builds
with `pluginTrpcUrl(PLUGIN_ID)`. Don't create a folder under
`apps/web/src/app/api/trpc/` — it would shadow the dynamic route, and
`check-api-routes` rejects it.

## Step 5 — register the plugin's permissions

Declaring `requiredPermissions` on a route/widget, listing keys under
`PluginManifest.permissions`, or calling `withPermission("key")` in a
router does not create anything in the database. If nobody has the
permission, the route/procedure is unreachable. Run:

```bash
pnpm --filter @repo/db run sync-permissions
```

This scans every `packages/plugin-<name>/src` file for permission keys
(both `withPermission(...)` calls in routers and
`requiredPermissions`/`permissions` arrays in manifests) and creates any
`Permission` row that doesn't exist yet. It only creates the row — nobody
has it yet, so the route/procedure stays unreachable until you assign the
permission to a role via the `admin-lite` plugin's Roles tab (or seed it in
`packages/db/prisma/seed.ts` if it should ship pre-assigned for the seeded
accounts, then `pnpm --filter @repo/db prisma db seed`).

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

If the plugin has a server router, also add its entry to
`apps/web/src/server/routers.ts` as shown in
[Step 4c](#4c-mount-the-router-in-the-host-server-only-one-line).

## Step 7 (optional) — contribute a dashboard widget

The host's `/` page (`apps/web/src/app/(shell)/page.tsx`) renders a grid of
widgets collected from every plugin's `PluginManifest.widgets` — the same
pattern as `nav`, but for the dashboard instead of the sidebar. Add one if
your plugin has something worth a glance at a glance (a count, an upcoming
item, a status).

A widget component must be **fully self-contained** — like a route's page
component, it sets up its own data fetching (its own tRPC provider, if it
needs one) and receives no props from the host:

```tsx
// packages/my-plugin/src/MySummaryWidget.tsx
"use client";
import { trpc } from "./client";

export function MySummaryWidget() {
  const query = trpc.list.useQuery();
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-4">
      <h2 className="text-sm font-medium">My Plugin</h2>
      <p className="text-sm">{query.data?.length ?? 0} items</p>
    </div>
  );
}
```

If the widget needs the plugin's own tRPC client, extract the
`QueryClient`/`trpc.Provider` bootstrap into a shared `<MyPluginProvider>`
so the route's page and the widget don't duplicate it — see
`@repo/plugin-tasks`'s `TasksProvider.tsx`, reused by both `TasksPage` and
`TaskSummaryWidget`.

```ts
// packages/my-plugin/src/manifest.ts
export const myPlugin: PluginManifest = {
  // ...nav, routes...
  widgets: [{ id: "my-plugin-summary", component: MySummaryWidget, order: 10 }],
};
```

No further host wiring needed — `apps/web/src/app/(shell)/page.tsx` reads
`plugins[].widgets` from the same registry `nav`/`routes` already come
from. If the widget should only show for some users, set
`requiredPermissions` on the widget itself (there's no route to infer it
from, unlike `PluginRoute`).

## Step 8 — test the router

Every plugin with a server router should have `src/router.test.ts`. Tests
use vitest, mock `@repo/db`, and call procedures through `createCaller`
with a fake session — no database needed. Add to `package.json`:

```json
{
  "devDependencies": { "vitest": "catalog:" },
  "scripts": { "test": "vitest run" }
}
```

```ts
// src/router.test.ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import { myRouter } from "./router";

// vi.mock is hoisted above imports, so its factory may only use vi.hoisted() values.
const { db } = vi.hoisted(() => ({
  db: { thing: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn() } },
}));
vi.mock("@repo/db", () => ({ db }));

const callerFor = (userId: string, permissions: string[] = []) =>
  myRouter.createCaller({ session: { userId, roles: [], permissions } });

beforeEach(() => vi.clearAllMocks());

describe("list", () => {
  it("only queries the caller's rows", async () => {
    db.thing.findMany.mockResolvedValue([]);
    await callerFor("u1").list();
    expect(db.thing.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ ownerId: "u1" }) }),
    );
  });
});
```

What to cover, at minimum: scoping to `ctx.session.userId` for private
data, `NOT_FOUND` for another user's id, `FORBIDDEN` without the required
permission for `withPermission` procedures, and any rule the router
enforces itself (dates, deadlines, limits). `plugin-tasks` and
`plugin-announcements` have short tests to copy from.

```bash
pnpm --filter @repo/plugin-my-plugin test
```

## Step 9 (optional) — settings

Declare a schema and the host does the rest: it stores values per user and
as admin-set defaults, and renders a form for them on `/settings`. No
settings UI in the plugin. (ROADMAP E4, [ADR-004](adr/ADR-004-plugin-lifecycle-and-settings.md).)

```ts
// packages/my-plugin/src/settings.ts — imported by the manifest AND the router
import { z } from "zod";

export const myPluginSettings = z.object({
  pageSize: z.number().int().min(5).max(100).default(20).meta({ title: "Items per page" }),
  showDone: z.boolean().default(true),
  sort: z.enum(["newest", "oldest"]).default("newest"),
});
```

```ts
// manifest.ts
export const myPlugin: PluginManifest = { /* ... */ settings: myPluginSettings };
```

```ts
// router.ts — server-only; add "@repo/core-plugins": "workspace:*" to dependencies
import { getPluginSettings } from "@repo/core-plugins";

const settings = await getPluginSettings(PLUGIN_ID, myPluginSettings, ctx.session.userId);
settings.pageSize; // number, always valid
```

Rules:

- **Flat, and every field has a `.default()`**: booleans, numbers/integers
  (with `min`/`max`), strings (`maxLength`), string enums. Anything else
  (nested objects, arrays, a field without a default) makes
  `describeSettings` throw. Add a test that calls
  `describeSettings(mySettings)`, like plugin-pomodoro's `router.test.ts`,
  so you find out before the settings page does.
- **Values resolve per field**: the user's value → the admin's "Defaults for
  everyone" (needs `admin.plugins.manage`) → the schema default. Only
  overrides are stored.
- **Changing the schema is safe.** Stored values are re-validated on every
  read, and one that no longer fits falls back to the next layer. Renaming
  a field loses its stored values: everyone gets the default again.
- Read settings on the **server**: they're what makes a value trustworthy
  (pomodoro takes its session length from them, not from the client). If
  the page needs to show them, return them from a query, like pomodoro's
  `status`.

## Step 10 (optional) — talk to other plugins

Plugins never import each other. They cooperate through three contracts
(ROADMAP E5, [ADR-005](adr/ADR-005-plugin-communication.md)).

**Emit an event** (server). Define it in `src/events.ts`: that file is your
public contract, so never break a published version, add a new one.

```ts
import { defineEvent } from "@repo/trpc";
export const noteShared = defineEvent("my-plugin.note.shared", 1, z.object({ noteId: z.string() }));

// in a procedure, after your own write succeeded:
await ctx.events?.emit(noteShared, { noteId: note.id });
```

You can only emit `<your id>.*` events. `emit` waits for listeners but never
fails because of one.

**Listen to an event** (server). Copy just the fields you need into your own
`defineEvent` with the same name and version (don't import the other
plugin), and export the listeners from a `./listeners` subpath:

```ts
// src/listeners.ts — package.json: "exports": { "./listeners": "./src/listeners.ts" }
const noteShared = defineEvent("notes.note.shared", 1, z.object({ noteId: z.string() }));
export const myListeners = [
  defineListener(noteShared, "logShare", async (payload, { session }) => { /* ... */ }),
];
```

Then register them in `apps/web/src/server/events.ts`:
`{ pluginId: myPlugin.id, listeners: myListeners }`
(`check-api-routes` fails if you forget). A payload that doesn't fit your
schema skips your listener; a throw is logged. Test it like
`plugin-habits/src/listeners.test.ts`: a real `createEventBus` with a mocked db.

**Fill another plugin's slot** (UI). Add a self-contained component, the
same kind as a dashboard widget:

```ts
contributions: [{ slot: "profile.sections", id: "my-card", component: MyProfileCard }],
```

**Offer a slot**: declare it, then render it where it goes.

```ts
slots: [{ id: "my-plugin.sidebar", description: "Small cards, no props" }],
```
```tsx
import { Slot } from "@repo/plugin-contract/slots";
<Slot name="my-plugin.sidebar" className="flex flex-col gap-4" />
```

**Declare what you're built against**: `dependsOn: { tasks: "^1.0.0" }`.
The server refuses to start if Tasks is missing or its `version` doesn't
satisfy the range. It doesn't switch your plugin off when Tasks is
disabled at runtime, so your integration should simply do nothing then.

## Runtime enable/disable

Admins can switch any plugin off, or limit it to some roles, from Admin →
Plugins (ROADMAP E3). Your plugin needs no code for it: the host hides its
nav and widgets, shows a "turned off" page instead of its routes, and its
tRPC endpoint answers every call with `FORBIDDEN`. Its data is never
deleted. Don't assume your page is the only thing that can fail a call:
show query errors, since a user may have the page open when it's switched
off.

## Verifying a new plugin end-to-end

1. `pnpm install` (new workspace deps).
2. If you added permissions: `pnpm --filter @repo/db run sync-permissions`,
   then assign them to a role (Admin panel or `seed.ts` + `prisma db seed`).
3. If the plugin has a server router: `pnpm --filter web run check-api-routes`
   and `pnpm --filter @repo/plugin-my-plugin test`.
4. `pnpm typecheck` — catches type errors, but **not** the client/server
   bundling mistake (rule below).
5. `pnpm --filter web build` — this is what actually catches a server-only
   import leaking into `manifest.ts`. If it fails with
   `Module not found: Can't resolve 'net'` (or `'tls'`, `'fs'`, etc.), you
   imported server-only code *as a value* from a file on the client bundle's
   import graph — almost always `manifest.ts` importing `router.ts` directly
   instead of `client.ts` importing it with `import type`.
6. `pnpm dev`, log in as a user with the new permission, confirm the nav
   item appears and the route renders. Log in as a user without it, confirm
   the nav item is hidden and the route shows the `Forbidden` page. If the
   plugin has a server API, exercise a query/mutation from its page and
   confirm it hits `/api/trpc/<plugin-id>` (browser devtools → Network) and
   returns data, not a 404/`NOT_FOUND`.

## Checklist (things that have already broken this repo once)

- [ ] `manifest.ts` does not import `@repo/db`, `@repo/trpc`, or any router
      *as a value* (type-only imports are fine).
- [ ] The server router lives in its own file (`router.ts`) and is exported
      via a dedicated `package.json` `exports` subpath, not attached to the
      manifest object.
- [ ] The client (`client.ts`) imports the router's **type only**
      (`import type`), and its exported `trpc` const has an explicit
      `ReturnType<typeof createTRPCReact<...>>` annotation (avoids TS2742).
- [ ] The router is mounted in `apps/web/src/server/routers.ts`
      (`[myPlugin, myPluginRouter]`), and the plugin's client uses
      `pluginTrpcUrl(PLUGIN_ID)`, not a hardcoded URL
      (`pnpm --filter web run check-api-routes` checks both).
- [ ] The plugin package does not depend on `apps/web`, directly or via a
      type-only import — that's a circular workspace dependency.
- [ ] The plugin doesn't import another plugin either. Use events, slots
      and `dependsOn` (Step 10).
- [ ] Every `withPermission(...)` key used actually exists as a `Permission`
      row and is assigned to at least one `Role` (via seed or DB).
- [ ] Any `@/*`-style import inside the plugin package resolves against
      *its own* `tsconfig.json` — if in doubt, use relative imports.
- [ ] If a component uses a Tailwind utility class no other already-scanned
      file uses yet (check by actually looking, not guessing), verify it
      renders styled in the browser — a missing `@source` glob fails
      silently (0×0, no radius, no color), not with a build error. See the
      root README's [build rules, #10](../README.md#rules-to-avoid-breaking-the-build).
- [ ] `pnpm --filter web build` passes, not just `pnpm typecheck`.
