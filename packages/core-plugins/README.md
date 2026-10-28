# `@repo/core-plugins`

Server-only runtime state of plugins (ROADMAP E3/E4/E5,
[ADR-004](../../docs/adr/ADR-004-plugin-lifecycle-and-settings.md)). Depends
on `@repo/db`, so never import it from manifests, pages or widgets.

## Lifecycle

- `loadInstallations()`: every `PluginInstallation` row, as
  `Map<pluginId, { enabled, roleNames }>`.
- `isPluginEnabledFor(plugin, installations, roles)`: no row → enabled for
  everyone; `enabled: false` → off for everyone; a role list → only users
  holding one of the roles; `alwaysEnabled` plugins ignore their row.

The host calls these (`apps/web/src/server/pluginState.ts` and the tRPC
route); admin-lite writes the rows.

## Settings

- `getPluginSettings(pluginId, schema, userId)`: what a plugin router
  calls. Resolves user → global → schema default, per field, re-validating
  stored values (`resolveSettings` from `@repo/plugin-contract`).
- `savePluginSettings({ pluginId, schema, scope, userId, values })`:
  validates, stores only the fields that differ from the layer below, and
  deletes the row if nothing is left. Returns field errors instead of
  throwing. **Doesn't authorize.** That's the caller's job.
- `resetPluginSettings(...)`, `loadSettingLayers(...)`.

```ts
import { getPluginSettings } from "@repo/core-plugins";
const { workMinutes } = await getPluginSettings(PLUGIN_ID, pomodoroSettings, ctx.session.userId);
```

## Plugin graph (ADR-005)

- `checkPluginGraph(plugins)`: `{ errors, warnings }`. Errors: duplicate
  ids, non-semver versions, `dependsOn` targets that are missing, have an
  incompatible version or an invalid range, or are the plugin itself; slot
  ids not prefixed with the owner's id or declared twice; duplicate
  contributions. Warning: a contribution to a slot no registered plugin
  declares.
- `assertPluginGraph(plugins)`: logs the warnings, throws one error listing
  every error. Called from `apps/web/src/instrumentation.ts` at server start.

Pure (no db), covered by `graph.test.ts`.
