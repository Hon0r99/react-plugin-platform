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
import type { PluginManifest, PluginRoute, NavItem, Permission } from "@repo/plugin-contract";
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

| Field                 | Type            | Description                              |
|-----------------------|-----------------|------------------------------------------|
| `path`                | `/${string}`    | Route path                               |
| `component`           | `ComponentType` | React component to render                |
| `requiredPermissions` | `Permission[]`  | Permissions required to access the route |

**`NavItem`** — defines a navigation entry:

| Field   | Type         | Description         |
|---------|--------------|---------------------|
| `label` | `string`     | Display name        |
| `href`  | `/${string}` | Navigation link     |
| `order` | `number`     | Optional sort order |

**`Permission`** — a plain string, e.g. `"plugin-hello:view"`.