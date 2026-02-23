# `@repo/typescript-config`

Shared TypeScript configuration for the workspace.

## Configs

| Config        | File          | Use for                                  |
|---------------|---------------|------------------------------------------|
| Base          | `base.json`   | Node.js utilities, shared types, configs |
| Next.js       | `nextjs.json` | Next.js applications                     |
| React Library | `react.json`  | React component libraries                |

## Usage

Install the package in your workspace package:
```json
{
  "devDependencies": {
    "@repo/typescript-config": "workspace:*"
  }
}
```

Then extend the appropriate config in your `tsconfig.json`.

**Next.js app:**
```json
{
  "extends": "@repo/typescript-config/nextjs",
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx"],
  "exclude": ["node_modules"]
}
```

**React library:**
```json
{
  "extends": "@repo/typescript-config/react",
  "include": ["src"],
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  }
}
```

**Node.js / utilities:**
```json
{
  "extends": "@repo/typescript-config/base",
  "include": ["src"],
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  }
}
```