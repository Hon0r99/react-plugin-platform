# ADR-001: tRPC for the API Layer

## Status
Accepted

## Context
The project uses a plugin architecture where each plugin is a separate package
in the monorepo. We needed to decide how plugins expose their endpoints
to the host application.

## Decision
Use tRPC. Each plugin exports its own router, which is mounted into
the root `appRouter` in `apps/web`.

## Reasons
- Each plugin fully owns its API logic
- No need to manually create `route.ts` files in `apps/web` per endpoint
- End-to-end type safety without code generation
- Single client (`apps/web`) — tRPC doesn't lose its advantages

## Alternatives Considered
- **Next.js API Routes** — plugin logic could live in the plugin package,
  but route files still had to be created manually in `apps/web`
- **Server Actions** — not suitable for plugins, tightly coupled to components

## Consequences
- Requires a shared `@repo/trpc` package with base router and procedures
- All plugins that expose API endpoints depend on this package