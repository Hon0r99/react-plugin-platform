# `@repo/core-rbac`

Core Role-Based Access Control (RBAC) logic for the workspace. Provides shared types and utilities for permission checking used by the host app and plugins.

## Usage

Add the package to your app or plugin:
```json
{
  "dependencies": {
    "@repo/core-rbac": "workspace:*"
  }
}
```

Import types and utilities:
```ts
import { hasPermissions } from "@repo/core-rbac";
import type { Permission, GrantedPermissions, RequiredPermissions } from "@repo/core-rbac";
```

## API

**`hasPermissions(granted, required)`** — checks whether all required permissions are present in the granted set:
```ts
hasPermissions(["admin:view", "admin:edit"], ["admin:view"]); // true
hasPermissions(["admin:view"], ["admin:edit"]);               // false
hasPermissions(["admin:view"], []);                           // true — no requirements
hasPermissions([], ["admin:view"]);                           // false — nothing granted
```

**`Permission`** — a plain string, e.g. `"admin:view"`.

**`GrantedPermissions`** — list of permissions the current user has, `Permission[] | undefined`.

**`RequiredPermissions`** — list of permissions needed to access a resource, `Permission[] | undefined`.