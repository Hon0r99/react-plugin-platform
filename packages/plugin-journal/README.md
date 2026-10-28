# `@repo/plugin-journal`

A private per-user daily journal: one entry per day, a list page (`/journal`)
and a per-date detail page (`/journal/2026-07-04`). This is the reference
plugin for **dynamic route segments** — the first (and, as of writing,
only) plugin route with a `:segment` token, built specifically to force the
platform to support them. See ROADMAP.md P9.

## Structure

```
src/
  manifest.ts               # PluginManifest — nav + two routes + widget
  router.ts                 # tRPC router (list/byDate/save/delete). Server-only.
  client.ts                 # Typed tRPC React client for router.ts. Client-safe.
  date.ts                   # "YYYY-MM-DD" date-key helpers (client-clock only)
  JournalProvider.tsx       # QueryClient + trpc.Provider bootstrap
  JournalListPage.tsx       # /journal route: all entries, newest first
  JournalEntryPage.tsx      # /journal/:date route: read/write one day's entry
  JournalTodayWidget.tsx    # dashboard widget: today's entry preview
```

## Dynamic routes (`/journal/:date`)

`manifest.ts` declares `{ path: "/journal/:date", component: JournalEntryPage }`.
The host's `resolveRoute()` (`apps/web/src/core/plugins/resolve.ts`) matches
`path` against the current pathname segment-by-segment; a `:date` segment
matches any single path segment and its value is passed to the route's
component as `params.date` (see `@repo/plugin-contract`'s `RouteParams`).
`JournalEntryPage` reads `params.date` to know which day it's showing —
there is no other way for it to learn the date, which is exactly the
"detail page" pattern P9 said the platform couldn't support.

## Data model

`JournalEntry` (`packages/db/prisma/schema.prisma`): `date` (a
`"YYYY-MM-DD"` string, not a `DateTime`), `body`, `ownerId` (→ `User`,
`onDelete: Cascade`), `@@unique([ownerId, date])`. Using a string date key
supplied by the client — rather than a server-computed "today" — sidesteps
the timezone inconsistency described in ROADMAP.md P16 instead of adding a
third disagreeing definition of "today" to the two that already exist.

## Server router (`journalRouter`)

Every procedure is `protectedProcedure`, scoped to `ctx.session.userId` —
same private-per-user model as `plugin-tasks` and `plugin-habits`, no
permission required:

- `list({ page? })` — the caller's entries, newest date first, paginated:
  `{ page }` in (1-indexed, optional, default 1), `{ items, totalCount,
  page, pageSize }` out, `pageSize` 20 (ROADMAP.md P17).
  `JournalListPage` has Prev/Next controls. Same convention as
  `plugin-admin-lite`'s `users.list` — copy it for new flat lists.
- `byDate({ date })` — returns the entry for that date, or `null` if none
  exists yet. Deliberately **not** `NOT_FOUND`: most dates have no entry,
  so that's the normal state, not an error — the detail page shows a
  compose form instead of an error message.
- `save({ date, body })` — upsert, scoped by `{ ownerId, date }`. One call
  handles both "write today's entry" and "edit an existing one".
- `delete({ date })` — `deleteMany` (not `delete`) scoped by
  `{ ownerId, date }`, so deleting an already-deleted or nonexistent entry
  is a no-op rather than a thrown error. Unlike `plugin-tasks`'s
  `NOT_FOUND`-for-foreign-id convention, there's no id to leak here — a
  caller can only ever address their own `(ownerId, date)` pair.

## Dashboard widget (`JournalTodayWidget`)

Shows a preview of today's entry (client-computed `todayKey()`) or a
"write today's entry" prompt, linking to `/journal/<today>`. Reuses
`JournalProvider` like the two route pages.

## Tests

```bash
pnpm --filter @repo/plugin-journal test
```

`router.test.ts` covers `list` (pagination, scoping), `byDate`, `save` and
`delete`.

## Registration

Registered in `apps/web/src/core/plugins/registry.ts` (client-safe
manifest) and `apps/web/src/app/api/trpc/journal/[...trpc]/route.ts`
(server router), plus `"@repo/plugin-journal": "workspace:*"` in
`apps/web/package.json`.
