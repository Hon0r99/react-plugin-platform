# `@repo/plugin-pomodoro`

A private Pomodoro timer (`/pomodoro`): 25 minutes of focus, 5 minutes of
break by default (both configurable on `/settings`, see below), auto-transitioning between the two, with a live countdown. Same
"strictly private, any authenticated user" model as `plugin-tasks` /
`plugin-habits`, but the first plugin in this repo built around a
**live-updating timer** instead of forms/dialogs — no create/edit/delete UI
at all, just start/stop.

## Structure

```
src/
  manifest.ts             # PluginManifest — nav + route. No requiredPermissions.
  router.ts                 # tRPC router (status/start/complete/stop). Server-only.
  client.ts                  # Typed tRPC React client for router.ts. Client-safe.
  PomodoroProvider.tsx          # QueryClient + trpc.Provider bootstrap
  PomodoroPage.tsx                # /pomodoro route: countdown, progress bar, start/stop
  localDay.ts                      # Client-only: start of the browser's local day.
  router.test.ts                    # vitest
```

Same per-plugin endpoint pattern as the other plugins with a server API —
`/api/trpc/pomodoro` — see
[Architecture → why each plugin gets its own endpoint](../../README.md#why-each-plugin-gets-its-own-trpc-endpoint-and-client-not-one-merged-approuter).

## Data model

`PomodoroSession` (`packages/db/prisma/schema.prisma`): `phase` (`WORK` /
`BREAK`), `startedAt`, `durationSec`, `completedAt` (null while running),
`completed` (`true` = ran the full duration via `complete`, `false` =
stopped early via `stop`). Only `phase: WORK, completed: true` sessions
count toward "completed today".

## Why the timer is server-anchored, not client-only

The client never stores "how much time is left" as its own state — it only
stores `startedAt` and `durationSec` (both from the server) and computes
`remaining = startedAt + durationSec*1000 - Date.now()` on every tick. This
means refreshing the page mid-session, or closing and reopening the tab,
recovers the exact correct remaining time instead of resetting the
countdown to a full 25 minutes. The alternative (storing `remainingMs` in
React state and just decrementing it locally) is the natural first instinct
and works fine until the very first page refresh, which is why it's called
out here specifically — this plugin's whole point is to get that right.

## Server router (`pomodoroRouter`)

Every procedure uses `protectedProcedure`, scoped to `ctx.session.userId`:

- `status({ dayStart })` — the current active session (`completedAt:
  null`), if any, plus `completedToday`: the count of completed `WORK`
  sessions with `completedAt` in `[dayStart, dayStart + 24h)`. `dayStart` is
  required and comes from the client (see below).
- `start` — always starts a `WORK` session (a Pomodoro always begins with
  focus time; breaks only ever happen via `complete`'s auto-transition).
  Throws `CONFLICT` if a session is already active — only one at a time.
- `complete({ id })` — called by the client once its local countdown hits
  zero. **Recomputes and re-checks the deadline server-side**
  (`Date.now() >= startedAt + durationSec*1000`) rather than trusting the
  client's claim that time is up — throws `BAD_REQUEST` otherwise. On
  success, marks the session `completed: true` and immediately creates the
  next phase's session (`WORK` → `BREAK` → `WORK` → ...), returning it so
  the client can swap straight to the new countdown.
- `stop({ id })` — ends the active session early (`completed: false`).
  Doesn't count toward "completed today" and does **not** auto-start the
  next phase — the user has to hit "Start" again.

### Whose "today"?

The router never computes "today" from its own clock (ROADMAP.md P16).
The client passes `dayStart = startOfLocalDay()` from `localDay.ts` — the
start of the user's **local** calendar day as a real instant — so
"completed today" resets at the user's midnight, not at UTC midnight or the
server's midnight.

## UI (`PomodoroPage` / `Timer`)

A single `useEffect` drives the countdown: it computes `plannedEnd` once
per active-session id, then ticks every 250ms comparing against
`Date.now()`. When it crosses zero, it calls `complete` exactly once (a
`ref` guards against firing twice) and lets the `status` query refetch pick
up the new phase. `status` also polls every 5s as a safety net — mostly for
multi-tab correctness (finishing a session in one tab reflects in another
within 5s) rather than because the tick logic needs it.

## Tests

```bash
pnpm --filter @repo/plugin-pomodoro test
```

`router.test.ts` covers `status` (uses `dayStart`, not the server clock),
the one-active-session rule, the server-side deadline check in `complete`,
the WORK → BREAK → WORK auto-transition, and `NOT_FOUND` for another
user's session.

## Registration

Registered in `apps/web/src/core/plugins/registry.ts` (client-safe
manifest) and `apps/web/src/server/routers.ts`
(server router), plus `"@repo/plugin-pomodoro": "workspace:*"` in
`apps/web/package.json`.

## Settings

The first plugin with settings (ROADMAP E4, ADR-004). `src/settings.ts`
declares `workMinutes` and `breakMinutes`; the manifest exposes the schema
so the host renders the form on `/settings`, and the router reads the
resolved values with `getPluginSettings` from `@repo/core-plugins` when a
session starts. The length is copied into `durationSec` on the session
row, so changing settings mid-session never moves a running timer's end.
`status` also returns the settings, for the page subtitle.
