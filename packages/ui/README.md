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