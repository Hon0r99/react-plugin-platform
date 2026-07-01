# `@repo/plugin-hello`

Minimal reference plugin: a single nav item and route, no server router. Use
this as the starting point when your plugin doesn't need its own API — see
[`docs/PLUGINS.md`](../../docs/PLUGINS.md) for the full authoring guide.

## Structure

```
src/
  manifest.ts     # PluginManifest — nav + route
  hello-page.tsx  # the page rendered at /hello
```

## Manifest

```ts
export const helloPlugin: PluginManifest = {
  id: "hello",
  name: "Hello",
  version: "1.0.0",
  nav: [{ label: "Hello", href: "/hello", order: 10 }],
  routes: [
    {
      path: "/hello",
      component: HelloPage,
      requiredPermissions: ["hello.read"],
    },
  ],
};
```

`hello.read` must exist as a `Permission` and be assigned to a `Role` in
`packages/db/prisma/seed.ts` (already true for both seeded roles) — otherwise
no one can see the nav item or open the route.

## Registration

Registered in `apps/web/src/core/plugins/registry.ts` and depended on from
`apps/web/package.json`. It has no server router, so it does **not** need an
`apps/web/src/app/api/trpc/<plugin-id>/[...trpc]/route.ts` file — see
[`packages/plugin-admin-lite`](../plugin-admin-lite) for a plugin that has
one.
