# `@repo/plugin-tasks`

A private per-user task board (`/tasks`): create, edit, move between
To do / In progress / Done, and delete tasks. Nobody else — not even an
admin — can see or touch another user's tasks. Use this as the reference
for a plugin with its own Prisma model and ordinary (non-RBAC, non-system)
user data, as opposed to `plugin-admin-lite` (system entities, permission
gated) or `plugin-profile` (a singleton "me" resource).

## Structure

```
src/
  manifest.ts             # PluginManifest — nav + route + widget. No requiredPermissions.
  router.ts                # tRPC router (list/create/update/setStatus/delete). Server-only.
  client.ts                 # Typed tRPC React client for router.ts. Client-safe.
  TasksProvider.tsx           # QueryClient + trpc.Provider bootstrap, shared by the two below
  TasksPage.tsx                # /tasks route: renders the board inside <TasksProvider>
  TaskSummaryWidget.tsx         # dashboard widget: counts + upcoming/overdue tasks
```

Same three-entry-point `exports` map and per-plugin endpoint
(`/api/trpc/tasks`) as the other plugins with a server API — see
[Architecture → why each plugin gets its own endpoint](../../README.md#why-each-plugin-gets-its-own-trpc-endpoint-and-client-not-one-merged-approuter).

## Data model

`Task` (`packages/db/prisma/schema.prisma`): `title`, `description?`,
`status` (`TODO` / `IN_PROGRESS` / `DONE`, default `TODO`), `dueDate?`,
`ownerId` (→ `User`, `onDelete: Cascade`), timestamps.

## Server router (`tasksRouter`)

Every procedure uses `protectedProcedure` — any authenticated user, no
specific permission. Every query/mutation is scoped to
`ctx.session.userId`:

- `list` — only the current user's tasks, soonest `dueDate` first, capped
  at **200** (`take: 200`, ROADMAP.md P17). Not paginated on purpose: it
  feeds a 3-column board where per-column pages would be awkward; the
  ordering keeps the most relevant tasks inside the cap.
- `create({ title, description?, dueDate? })` — always creates with
  `ownerId: ctx.session.userId`; there is no way to create a task for
  someone else (see [Assignment](#why-tasks-cant-be-assigned-to-someone-else)).
- `update({ id, title, description?, dueDate? })`, `setStatus({ id, status, today })`,
  `delete({ id })` — each first calls a shared `requireOwnTask(id, userId)`
  helper that loads the task and throws `NOT_FOUND` (not `FORBIDDEN`) if it
  doesn't exist *or* belongs to someone else. Returning `NOT_FOUND` in both
  cases avoids revealing that a given id belongs to another user.

## Events (ADR-005)

`src/events.ts` is this plugin's public event contract.
`setStatus` emits **`tasks.task.completed@1`**
`{ taskId, title, tags, completedOn }` when a task moves into DONE from
another status. `tags` are the `#hashtags` in the title (`extractTags`,
lowercased, unique); `completedOn` is the caller's local date, which is why
`setStatus` takes `today`. Plugin-habits listens to it to check habits in.
Never change v1's payload in a breaking way: add v2 and emit both for a
while.

## Why no permission is required

Like `plugin-profile`, the route has no `requiredPermissions`, so the nav
item and page are open to any authenticated session. There's no
`tasks.manage_all`-style permission for a role to see everyone's tasks —
visibility is hardcoded to "owner only" in every procedure, not
configurable per role. If you need an admin-oversight variant later, that's
a deliberate, separate feature (a `withPermission("tasks.manage_all")`
branch in each procedure that drops the `ownerId` filter), not the default.

## Why tasks can't be assigned to someone else

`create` never takes an `ownerId` or `assigneeId` in its input — the owner
is always `ctx.session.userId`. This keeps the router simple (no need to
check "can user A create/reassign a task for user B") and matches the
"strictly private" model above. Supporting assignment would mean adding an
`assigneeId` field, a permission to assign to others, and a user-picker in
the UI — a bigger, separate feature.

## Dashboard widget (`TaskSummaryWidget`)

Registered via `PluginManifest.widgets` (see
[docs/PLUGINS.md → Step 7](../../docs/PLUGINS.md#step-7-optional--contribute-a-dashboard-widget)),
rendered by the host on `/`. Shows counts per status and up to five
upcoming/overdue tasks (sorted by `dueDate`, `DONE` tasks excluded,
overdue ones highlighted). Reuses `TasksProvider` — a widget is just as
self-contained as a route's page component, so it needs its own tRPC
provider too; extracting `TasksProvider` is what lets `TasksPage` and
`TaskSummaryWidget` share that setup instead of duplicating it.

## Tests

```bash
pnpm --filter @repo/plugin-tasks test
```

`router.test.ts` covers the ownership convention (`NOT_FOUND` for another
user's task), `list` scoping and `create`.

## Registration

Registered in `apps/web/src/core/plugins/registry.ts` (client-safe
manifest) and `apps/web/src/server/routers.ts` (server
router), plus `"@repo/plugin-tasks": "workspace:*"` in
`apps/web/package.json`.
