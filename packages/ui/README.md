# `@repo/ui`

Shared UI component library for the workspace, built with [shadcn/ui](https://ui.shadcn.com/), Tailwind CSS v4, and Radix UI.

## Stack

- **shadcn/ui** — component primitives
- **Radix UI** — accessible headless components
- **Tailwind CSS v4** — styling
- **CVA** — component variants
- **Lucide React** — icons

## Usage

Import global styles in your app entry point:
```ts
import "@repo/ui/globals.css";
```

Import components:
```tsx
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { cn } from "@repo/ui/lib/utils";
```

## Adding new components

Run from `apps/web`:
```bash
pnpm dlx shadcn@latest add <component>
```

## Structure
```
src/
├── components/   # shadcn/ui components
├── lib/          # utilities (cn, etc.)
├── hooks/        # shared React hooks
└── styles/       # global CSS with Tailwind
```

## Content scanning (`@source` in `globals.css`)

`globals.css`'s `@source` directives (`../../../../apps/**` and
`../../../*/src/**`, relative to the CSS file itself) are what makes
Tailwind generate CSS for classes used in `apps/web` and every
`packages/*/src` — this is the *only* mechanism, there's no other Tailwind
config in this repo. If a class isn't covered, using it doesn't error: the
element just renders with no styling for that utility (0×0 for a `size-*`
class, no radius for `rounded-*`, etc.), because no other already-scanned
file happened to use that exact class first. New plugin packages don't need
any change here (the glob already covers `packages/*/src`), but if you ever
move where plugin/app source lives, re-verify these paths — see the root
README's [build rules, #10](../../README.md#rules-to-avoid-breaking-the-build).