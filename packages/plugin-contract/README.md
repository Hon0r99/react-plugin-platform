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