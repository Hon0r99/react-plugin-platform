# ADR-005: Plugin-to-plugin communication (events, slots, dependsOn)

## Status
Accepted. Implements ROADMAP E5. Builds on
[ADR-003](ADR-003-single-dynamic-trpc-route.md) (the single tRPC route is
where `ctx.events` gets bound) and
[ADR-004](ADR-004-plugin-lifecycle-and-settings.md) (a disabled plugin's
listeners and contributions are skipped).

## Context
Plugins could not cooperate at all. The only way for Habits to react to
something in Tasks was to import `@repo/plugin-tasks`, which couples the two
packages: Habits would fail to build without Tasks, and nothing would stop
it from reaching into Tasks' internals. The roadmap asks for three things:

- **events**: server-side, typed `emit` / `on`;
- **slots**: a plugin declares a place in its UI, others fill it;
- **dependencies**: `dependsOn` with semver ranges, checked at startup.

The demo: completing a task tagged with a habit checks that habit in.

Constraints carried over: a plugin never imports `apps/web` or another
plugin's server code; manifests are client-safe; plugin pages are client
components.

## Decision

### Events
1. **Contracts by name and version.** `defineEvent(name, version, schema)`
   from `@repo/trpc`. Names are `<pluginId>.<entity>.<pastTenseVerb>`
   (`tasks.task.completed`), checked by a regex. A breaking payload change
   is a new `version`; listeners match on `name@version`, so an old
   listener simply stops receiving the new version instead of crashing on
   it.
2. **Each side owns its copy of the schema** (consumer-driven contracts).
   Tasks defines what it sends in `src/events.ts`; Habits declares the
   subset it reads in `src/listeners.ts`. Habits doesn't import Tasks.
   The bus validates twice: against the emitter's schema (a mismatch
   throws to the emitter, since it's the emitter's bug) and against each
   listener's (a mismatch skips that listener and logs).
3. **`ctx.events.emit(event, payload)`** in any procedure. `events` is an
   optional field of `Context`: the host always sets it, while router tests
   can leave it out and nothing is emitted. The emitter is bound to the
   plugin being called (in the dynamic route), and **a plugin may only
   emit `<its id>.*` events**, so no plugin can impersonate another.
4. **Listeners**: `defineListener(event, name, handler)`, exported from the
   plugin's `./listeners` subpath (server-only) and registered in
   `apps/web/src/server/events.ts`. `check-api-routes` fails if a
   registered plugin exports `./listeners` without an entry there.
   A handler gets the payload (parsed by its own schema) and
   `{ session, events }`: it acts as the user who caused the event.
5. **In-process and awaited.** `emit` runs every listener concurrently and
   waits for all of them before the mutation returns, so the side effect is
   there when the UI refetches. Emit **after** your own write succeeded.
6. **Failure isolation.** A throwing listener is logged and doesn't affect
   the emitter or other listeners. A listener running longer than 5 s is
   logged and no longer awaited. A chain of listeners emitting events stops
   at depth 3.
7. **Disabled plugins don't listen.** The bus asks the host whether the
   listener's plugin is enabled *for this user* (ADR-004) and skips it if
   not.

### Slots
8. **`slots: [{ id }]`** on the declaring plugin's manifest, id namespaced
   by its own id (`profile.sections`). It renders
   `<Slot name="profile.sections" />` from `@repo/plugin-contract/slots`,
   a separate `"use client"` subpath, because it creates a React context
   that server-only importers of the main entry can't load.
9. **`contributions: [{ slot, id, component, order?, requiredPermissions? }]`**
   on the contributing plugin's manifest. Like a dashboard widget, the
   component is self-contained and gets no props.
10. **The host fills slots on the server.** `[...slug]/page.tsx` collects
    contributions to the page's own slots from plugins enabled for the
    user, filters them by permissions, renders them to elements and passes
    them through `SlotProvider`. The declaring plugin never learns who
    contributed. Each contribution renders behind its own error boundary.

### Dependencies
11. **`dependsOn: { tasks: "^1.0.0" }`**: plugin id → semver range of its
    manifest `version`. `checkPluginGraph` (in `@repo/core-plugins`) also
    checks that versions are valid semver, ids unique, slot ids namespaced
    and unique, and contributions not duplicated.
12. **Checked once, at server start** (`src/instrumentation.ts`). Any error
    stops the server with a list of every problem. A contribution to a slot
    nobody declares is only a warning: it means an optional plugin isn't
    installed.
13. **Startup only, no runtime cascade.** `dependsOn` means "built against
    this version of that plugin's contracts". Switching Tasks off at
    runtime doesn't switch Habits off: its listener just stops firing.

### Demo
- Tasks emits `tasks.task.completed@1` `{ taskId, title, tags,
  completedOn }` when a task moves into DONE (not when re-saved as DONE).
  `tags` are the `#hashtags` in the title. `completedOn` is the client's
  local date, which `setStatus` now requires (`today`, as in Habits, P16).
- Habits gets an optional `taskTag` (lowercase, no `#`). Its listener checks
  in every habit of the user whose tag is in `tags`, for `completedOn`.
  Idempotent (`createMany` + `skipDuplicates` on `(habitId, date)`).
  `dependsOn: { tasks: "^1.0.0" }`.
- Profile declares `profile.sections`. Habits contributes a "Habits" card
  with current streaks.

## Edge cases, decided explicitly
- **Reopening a task doesn't undo the check-in.** The event says "was
  completed"; there's no compensating event. The user can untick the day.
- **Completing a task while Habits is off for the user** checks nothing
  in, now or later. Events aren't stored or replayed.
- **Listener side effects aren't in the emitter's transaction.** If Habits'
  write fails, the task is still DONE and the error is in the server log.
- **A slot rendered by a plugin that didn't declare it** gets nothing: only
  the page's own plugin's slots are filled.

## Alternatives considered
- **Import the emitter's event definitions** (`@repo/plugin-tasks/events`):
  one schema, simpler typing, but it's exactly the package dependency E5 is
  meant to remove.
- **Declaration merging** (`interface PluginEvents { ... }` augmented by
  each plugin): types only exist if the emitter's package is in the
  listener's program, so it's the same dependency in disguise, and nothing
  is checked at runtime.
- **Fire-and-forget delivery**: faster responses, but on serverless the
  work can be cut off after the response, and the UI would refetch before
  the check-in exists. A durable queue belongs to E10.
- **A module-level singleton bus**: no `ctx` plumbing, but no natural place
  to register listeners at startup in Next.js, and no way to bind the
  emitting plugin or the session.
- **Slots resolved on the client** (`SlotProvider` importing the registry):
  would work, since manifests are client-safe, but the enabled-plugins
  state is only known on the server and would have to be passed down
  anyway. Rendering on the server keeps one place deciding.
- **Runtime cascade for `dependsOn`** (dependency off → dependent off):
  correct for hard dependencies, but every integration we have degrades
  gracefully, and it would add a graph walk to four enforcement points.
  Add it when a plugin really can't work without another.

## Consequences
- `@repo/trpc` depends on zod; `Context` has an optional `events`.
- `@repo/plugin-contract` has a second entry point (`./slots`) and is a
  React library (`jsx` in its tsconfig).
- `@repo/core-plugins` depends on semver.
- `tasks.setStatus` requires `today`.
- Adding a listener needs a line in `server/events.ts`, checked by
  `check-api-routes`.
