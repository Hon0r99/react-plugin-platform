# `@repo/plugin-habits`

A private daily habit tracker (`/habits`): create a habit, tap a day on its
GitHub-style heatmap to mark it done, see current/best streaks. Same
"strictly private, any authenticated user" model as `@repo/plugin-tasks`,
but with a one-to-many child entity (`Habit` → `HabitCheckin`) and
server-computed aggregates (streaks) instead of a flat CRUD list.

## Structure

```
src/
  manifest.ts           # PluginManifest — nav + route. No requiredPermissions.
  router.ts               # tRPC router (list/create/update/delete/toggleCheckin). Server-only.
  client.ts                # Typed tRPC React client for router.ts. Client-safe.
  streaks.ts                 # Pure date/streak helpers — no framework or db dependency.
  HabitsProvider.tsx           # QueryClient + trpc.Provider bootstrap
  HabitsPage.tsx                 # /habits route: list of habits, create/edit/delete
  HeatmapGrid.tsx                 # 12-week × 7-day clickable grid for one habit
```

Same per-plugin endpoint pattern as the other plugins with a server API —
`/api/trpc/habits` — see
[Architecture → why each plugin gets its own endpoint](../../README.md#why-each-plugin-gets-its-own-trpc-endpoint-and-client-not-one-merged-approuter).

## Data model

`Habit` (`name`, `description?`, `ownerId` → `User`) has many
`HabitCheckin` (`habitId`, `date` — day precision via `@db.Date`, unique per
`(habitId, date)`). A checkin's existence *is* the "done" signal — there's
no separate boolean field.

## Server router (`habitsRouter`)

Every procedure uses `protectedProcedure`, scoped to `ctx.session.userId`,
with the same `requireOwnHabit` → `NOT_FOUND` pattern as `plugin-tasks`'s
`requireOwnTask` (see its README for why `NOT_FOUND` rather than
`FORBIDDEN`).

- `list` — for each of the user's habits, returns `checkinDates` (an array
  of `"YYYY-MM-DD"` strings, easy to look up from the client) plus
  server-computed `currentStreak` and `bestStreak`.
- `create` / `update` / `delete` — the usual pattern.
- `toggleCheckin({ habitId, date })` — creates the checkin if it doesn't
  exist, deletes it if it does. Rejects a `date` in the future
  (`BAD_REQUEST`) — you can't pre-mark tomorrow. Backfilling *past* days is
  allowed (clicking any past cell in the heatmap toggles it), there's no
  restriction to "today only".

### Streak calculation (`streaks.ts`)

Pure functions, no `db`/`trpc` import, so they're easy to reason about (and
could be unit tested independently, unlike the router itself):

- Dates are compared as `"YYYY-MM-DD"` string keys in UTC
  (`toDateKey`/`dateKeyToDate`), not `Date` object arithmetic — avoids
  local-timezone off-by-one bugs when comparing days.
- `computeStreaks(dates)` returns `{ current, best }`: `best` scans all
  checkins for the longest run of consecutive days ever; `current` counts
  backwards from today, but if today has no checkin yet, starts from
  yesterday instead — a streak isn't broken until the day actually ends.

## UI (`HeatmapGrid`)

A different visual pattern from `plugin-tasks`'s status columns or
`plugin-admin-lite`'s tables: a 12-week × 7-day grid of small buttons, one
per day, colored by whether that day has a checkin. Each cell is its own
`toggleCheckin` mutation — clicking one only invalidates and refetches
`list`, there's no separate "save" step.

## Registration

Registered in `apps/web/src/core/plugins/registry.ts` (client-safe
manifest) and `apps/web/src/app/api/trpc/habits/[...trpc]/route.ts` (server
router), plus `"@repo/plugin-habits": "workspace:*"` in
`apps/web/package.json`.

## A real bug this plugin's UI surfaced

Building `HeatmapGrid` (the first component in the repo to use a handful of
Tailwind utilities — `size-3`, `rounded-sm`, `gap-0.5` — that no
already-scanned file happened to use yet) revealed that
`packages/ui/src/styles/globals.css`'s `@source` paths were wrong: they
were one level short of reaching `apps/**` and never covered
`packages/*/src` at all. Every previous plugin's classes happened to
already be generated because some other, already-scanned file (mostly
`@repo/ui`'s own components) used the same utility first — so nothing broke
visibly until a component introduced a genuinely new one, which then
silently rendered at `0×0` / no radius (not a build error, not a console
warning). Fixed to `../../../../apps/**` and `../../../*/src/**`,
covering every plugin's `src/` by pattern instead of one entry per plugin.
See [root README's build rules](../../README.md#rules-to-avoid-breaking-the-build)
for the general lesson.
