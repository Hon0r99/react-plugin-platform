# `@repo/eslint-config`

Shared ESLint (flat config) presets for workspace packages. `apps/web` keeps
its own `eslint-config-next` setup; these presets mirror its TypeScript and
React-hooks rules so packages are held to the same standard.

| Preset  | Import                       | Use for                                  |
|---------|------------------------------|------------------------------------------|
| Base    | `@repo/eslint-config/base`   | Non-React packages (auth, db, trpc, ...) |
| React   | `@repo/eslint-config/react`  | Plugins and the UI kit                   |

## Usage

```json
{
  "devDependencies": {
    "@repo/eslint-config": "workspace:*",
    "eslint": "catalog:"
  },
  "scripts": {
    "lint": "eslint ."
  }
}
```

```js
// eslint.config.mjs
export { default } from "@repo/eslint-config/react";
```
