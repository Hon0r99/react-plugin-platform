# `@repo/plugin-announcements`

Announcements posted by admins, readable by everyone (`/announcements`),
plus a "latest announcement" dashboard widget. This is the reference plugin
for **shared, non-private data with an asymmetric permission model**: any
authenticated user can *read*, only holders of `announcements.manage` can
*write*. Compare `plugin-tasks` (private per-user data, no permission) and
`plugin-admin-lite` (everything permission-gated).

## Structure

```
src/
  manifest.ts                  # PluginManifest — nav + route + widget. No requiredPermissions on the route.
  router.ts                    # tRPC router (list/create/update/delete). Server-only.
  client.ts                    # Typed tRPC React client for router.ts. Client-safe.
  useHasPermission.ts          # session-permission check, used to hide write UI
  AnnouncementsProvider.tsx    # QueryClient + trpc.Provider bootstrap
  AnnouncementsPage.tsx        # /announcements route: list, compose/edit/delete for managers
  LatestAnnouncementWidget.tsx # dashboard widget: the newest announcement
  router.test.ts               # vitest
```

Same three-entry-point `exports` map (`.` / `./router` / `./client`) and
per-plugin endpoint (`/api/trpc/announcements`) as the other plugins with a
server API — see
[Architecture → why each plugin gets its own endpoint](../../README.md#why-each-plugin-gets-its-own-trpc-endpoint-and-client-not-one-merged-approuter).

## Data model

`Announcement` (`packages/db/prisma/schema.prisma`): `title`, `body`,
`publishedAt` (default `now()`, indexed), `authorId` (→ `User`,
`onDelete: Cascade`), timestamps.

## Server router (`announcementsRouter`)

- `list` — `protectedProcedure`: any authenticated user. Returns every
  announcement, newest first (`publishedAt desc`), with
  `author: { id, name }`.
- `create({ title, body })` — `withPermission("announcements.manage")`.
  Always sets `authorId: ctx.session.userId`.
- `update({ id, title, body })` / `delete({ id })` —
  `withPermission("announcements.manage")`. Throw `NOT_FOUND` for an id that
  doesn't exist. Any manager can edit or delete any announcement, not only
  their own — there's no per-author ownership check.

Unlike private plugins (`plugin-tasks`, `plugin-habits`), queries are not
scoped to `ctx.session.userId`: announcements are shared data.

**Known limitation:** `list` is unbounded — it wasn't part of the
pagination pass in ROADMAP.md P17. Fine while announcements are few; add
`{ page }` pagination like `plugin-journal`'s `list` if that changes.

## Permissions: the router is the gate, the UI only hides buttons

The route has no `requiredPermissions`, so everyone sees the nav item and
the page. `AnnouncementsPage` calls `useHasPermission("announcements.manage")`
to hide the compose/edit/delete controls for non-managers — that's a UX
convenience, **not** security. The real check is `withPermission(...)` in
the router, which rejects writes from anyone without the permission even if
they call the API directly.

`announcements.manage` is created and assigned to the `admin` role in
`packages/db/prisma/seed.ts`. To give it to another role, use the Admin
panel (`/admin`).

## Dashboard widget (`LatestAnnouncementWidget`)

Registered in the manifest's `widgets` (`order: 5`). Calls `list` and shows
the first (newest) item.

## Tests

```bash
pnpm --filter @repo/plugin-announcements test
```

`router.test.ts` covers: `list` readable without any permission; `create` /
`update` / `delete` rejected without `announcements.manage`; unauthenticated
callers rejected entirely; `create` attaches the caller as author;
`NOT_FOUND` for a missing id.

## Registration

Registered in `apps/web/src/core/plugins/registry.ts` (client-safe
manifest) and `apps/web/src/app/api/trpc/announcements/[...trpc]/route.ts`
(server router), plus `"@repo/plugin-announcements": "workspace:*"` in
`apps/web/package.json`.
