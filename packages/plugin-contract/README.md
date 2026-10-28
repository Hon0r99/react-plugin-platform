# `@repo/plugin-contract`

Shared contract between the host application and plugins. Defines the types and interfaces that every plugin must implement.

## Usage

Add the package to your plugin:
```json
{
  "dependencies": {
    "@repo/plugin-contract": "workspace:*"
  }
}
```

Import types:
```ts
import type { PluginManifest, PluginRoute, NavItem, DashboardWidget, Permission } from "@repo/plugin-contract";
```

## API

**`PluginManifest`** — the main contract every plugin must export:
```ts
export const manifest: PluginManifest = {
  id: "my-plugin",
  name: "My Plugin",
  version: "1.0.0",
  nav: [
    { label: "My Page", href: "/my-plugin", order: 10 }
  ],
  routes: [
    { path: "/my-plugin", component: MyPage, requiredPermissions: ["my-plugin:view"] }
  ],
  permissions: ["my-plugin:view"],
};
```

**`PluginRoute`** — defines a route exposed by the plugin:

| Field                 | Type                             | Description                              |
|-----------------------|-----------------------------------|-------------------------------------------|
| `path`                | `/${string}`                     | Literal (`/tasks`) or `:segment`-bearing (`/journal/:date`) path |
| `component`           | `ComponentType<{ params: RouteParams }>` | React component to render                |
| `requiredPermissions` | `Permission[]`                   | Permissions required to access the route |

A `:segment` token matches exactly one pathname segment (no wildcards, no
optional segments) and its value is passed to `component` via `params`
(`RouteParams = Record<string, string>`) — `{}` for a route with no
`:segment` tokens. See `@repo/plugin-journal`'s `/journal/:date` route for
a reference implementation.

**`NavItem`** — defines a navigation entry:

| Field   | Type         | Description         |
|---------|--------------|---------------------|
| `label` | `string`     | Display name        |
| `href`  | `/${string}` | Navigation link     |
| `order` | `number`     | Optional sort order |

**`DashboardWidget`** — an optional card a plugin contributes to the host's
`/` dashboard (`PluginManifest.widgets`):

| Field                 | Type            | Description                                          |
|-----------------------|-----------------|-------------------------------------------------------|
| `id`                  | `string`        | Unique across all plugins' widgets                    |
| `component`           | `ComponentType` | Self-contained — sets up its own data fetching, no props passed |
| `order`               | `number`        | Optional sort order                                    |
| `requiredPermissions` | `Permission[]`  | Optional; hidden if the session lacks these            |

Unlike `PluginRoute`, a widget has no matching page — nothing resolves its
permissions from a route, so it must declare `requiredPermissions` itself
if it needs gating. See `@repo/plugin-tasks`'s `TaskSummaryWidget` for a
reference implementation (ungated, since tasks require no permission).

**`Permission`** — a plain string, e.g. `"plugin-hello:view"`.
## Lifecycle and settings (ADR-004)

- **`alwaysEnabled?: boolean`**: the plugin can't be disabled or
  role-restricted at runtime (admin-lite uses it).
- **`settings?: PluginSettingsSchema`**: a flat `z.object` of booleans,
  numbers, strings and string enums, each with a `.default()`. The host
  renders the form from it on `/settings`.
- **`resolveSettings(schema, layers)`**: merges stored rows (most specific
  first) field by field, re-validating each value and falling back to the
  next layer / the default.
- **`describeSettings(schema)`**: serializable form fields; throws on an
  unsupported field or a missing default.
- **`settingsOverrides(values, base)`**: the fields that differ from
  `base`, which is all that gets stored.
- **`PluginCatalogEntry` / `toCatalogEntry(manifest)`**: plain data about a
  plugin for code that may not import manifests (admin-lite's router).

All of it is pure and client-safe. Storage lives in `@repo/core-plugins`.

## Plugin communication (ADR-005)

- **`slots?: SlotDeclaration[]`**: places in this plugin's pages other
  plugins can fill. Ids start with the plugin's own id.
- **`contributions?: SlotContribution[]`**: components this plugin puts
  into other plugins' slots (`{ slot, id, component, order?,
  requiredPermissions? }`).
- **`dependsOn?: Record<string, string>`**: plugin id → semver range,
  checked at server start by `checkPluginGraph` (`@repo/core-plugins`).
- **`@repo/plugin-contract/slots`** (`"use client"` subpath): `<Slot name>`
  renders a slot's contributions, each behind its own error boundary;
  `useSlot(name)` returns them for a custom layout; `SlotProvider` is
  host-only.

Events aren't here: they're server-only, in `@repo/trpc`.
