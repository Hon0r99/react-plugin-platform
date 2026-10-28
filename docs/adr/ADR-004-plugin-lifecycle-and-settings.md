# ADR-004: Runtime plugin lifecycle and schema-driven settings

## Status
Accepted. Implements ROADMAP E3 (enable/disable) and E4 (settings).
Builds on [ADR-003](ADR-003-single-dynamic-trpc-route.md): its single
dynamic route is where a disabled plugin's API gets switched off.

## Context
Until now the set of plugins was a compile-time list (`registry.ts`):
switching a plugin off meant a code change and a deploy, and a plugin had
no way to be configured except by editing constants (e.g. Pomodoro's
hardcoded 25/5 minutes). The roadmap asks for a lifecycle managed at
runtime from admin-lite, and for per-plugin settings that the host stores
and renders a form for.

Constraints carried over from ADR-002/003 and the README:
- a plugin never imports `apps/web` (circular workspace dependency), so
  admin-lite can't read the host registry directly;
- manifests are client-safe, so anything they carry must be too;
- `@repo/db` must never reach the browser bundle.

## Decision

### Lifecycle (E3)
1. **`PluginInstallation { pluginId, enabled, roles[] }`**, one optional
   row per plugin. **No row = enabled for everyone**, so a newly
   registered plugin works without a seed or migration step.
   `enabled: false` turns it off for everyone, admins included. A
   non-empty role list limits it to users holding at least one of the
   roles.
2. **The host enforces it in four places**, all server-side:
   the sidebar (the shell layout passes `enabledPluginIds` to the client
   nav), plugin pages (`[...slug]/page.tsx` renders `PluginDisabled`),
   dashboard widgets, and the tRPC route, which throws a `FORBIDDEN`
   `TRPCError` from `createContext` so every call in a batch fails as a
   regular tRPC error. The rows are read once per request (React `cache`).
3. **admin-lite manages it from a Plugins tab.** Its router becomes a
   factory, `createAdminRouter(catalog)`; the host passes
   `plugins.map(toCatalogEntry)` (plain data, no components) from
   `server/routers.ts`. Writes need the new `admin.plugins.manage`
   permission.
4. **`alwaysEnabled` on the manifest** exempts a plugin. admin-lite sets
   it: disabling the page that re-enables plugins would lock every admin
   out.

### Settings (E4)
5. **`settings: z.object({...})` on the manifest**: flat, each field a
   boolean, number, string or string enum with a `.default()`, labelled
   with `.meta({ title, description })`. zod is client-safe, so this
   doesn't break the manifest rule. The schema lives in the plugin's own
   `src/settings.ts`, so the router reads the same object.
6. **`PluginSetting { pluginId, scope, values }`**, `scope` = `"global"`
   (admin-set defaults) or a user id. Values resolve **per field**: user
   row → global row → schema default.
7. **Rows store only overrides**: what differs from the layer below at
   save time. A field a user never changed keeps following the admin's
   default when that changes. "Use defaults" deletes the row.
8. **Validation on read.** Every stored value is re-checked against the
   *current* field schema; one that no longer fits falls through to the
   next layer, unknown keys are ignored, new fields get their default.
   A schema change therefore never breaks a plugin and needs no data
   migration.
9. **The host renders the form** at `/settings` from the schema (via
   `z.toJSONSchema`, then `describeSettings` → serializable fields) and
   saves through server actions that repeat every check (signed in,
   plugin enabled and usable, `admin.plugins.manage` for the global
   scope). Plugins ship no settings UI.
10. **Plugins read values server-side** with
    `getPluginSettings(PLUGIN_ID, schema, userId)` from the new
    server-only `@repo/core-plugins` package.

## Edge cases, decided explicitly
- **A disabled plugin's data is kept.** Disabling only hides the plugin and
  refuses its API. Switching it back on restores everything. There is no
  "uninstall and purge" yet.
- **A page that's already open when its plugin is disabled** keeps
  rendering what it has, but its next API call fails with
  `FORBIDDEN: The <name> plugin is disabled`, and the next navigation
  shows `PluginDisabled`. No push to open tabs; that needs E9 (realtime).
- **The sidebar of other users** updates on their next full page load.
  The admin who made the change gets a `router.refresh()`.
- **Deleting a role that restricts a plugin is refused**. Otherwise
  removing the last listed role would silently open the plugin to everyone.
- **A role-restricted plugin** looks the same as a disabled one to users
  without the role.
- **A running Pomodoro session** keeps the length it started with:
  `durationSec` is stored on the row when the session starts.

## Alternatives considered
- **Context injection** (`ctx.plugins` for admin-lite): every router's
  context type and every test caller would have to carry it, for the
  sake of one router. The factory keeps the dependency explicit.
- **One host-owned "core" tRPC router** for lifecycle/settings: it would
  need a URL outside `[plugin]`, which ADR-003 forbids, and a client the
  plugins can't type against. Server actions cover the host's own pages.
- **Store full objects instead of overrides**: simpler, but an admin
  default would then never reach a user who had saved once.
- **Versioned settings migrations** (`version` + `migrate(old)`): the
  per-field fallback covers type changes, narrowed ranges, added and
  removed fields. Only renames lose the value. Add migrations when a
  plugin needs them.
- **A nullable `userId` with a unique index** instead of `scope`: Postgres
  treats NULLs as distinct, so the global row wouldn't be unique, and
  Prisma can't upsert on it. `userId` still exists, only for cascade
  delete.

## Consequences
- Every request reads `PluginInstallation` (one small query, cached per
  request for server components, done once per tRPC batch).
- `@repo/plugin-contract` now depends on zod and contains a little
  runtime logic (`resolveSettings`, `describeSettings`), all pure and
  covered by tests.
- `/settings` is a host route: a plugin can't use it, and the generator
  reserves the id `settings`.
- `check-api-routes` accepts a router built by a factory exported from the
  same package (`const adminRouter = createAdminRouter(...)`).
