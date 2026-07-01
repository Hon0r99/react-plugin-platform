# `@repo/auth`

`next-auth` configuration shared by the host application: a single
Credentials provider backed by `@repo/db`, JWT sessions carrying the user's
roles and permissions, and the `SessionUser` type used across the workspace.

## Usage

Add the package to your app:
```json
{
  "dependencies": {
    "@repo/auth": "workspace:*"
  }
}
```

```ts
import { authOptions } from "@repo/auth";
import type { SessionUser } from "@repo/auth";
```

Use it wherever next-auth needs config — the NextAuth route handler
(`apps/web/src/app/api/auth/[...nextauth]/route.ts`), server components
(`getServerSession(authOptions)`), and the tRPC context
(`apps/web/src/server/context.ts`).

## How sign-in works

1. `Credentials` provider looks up the user by email in `@repo/db`, compares
   the password against `passwordHash` with `bcryptjs`.
2. On success, it loads the user's roles and flattens their permissions into
   `{ id, name, email, roles, permissions }`.
3. The `jwt` callback copies `userId`/`roles`/`permissions` onto the token.
4. The `session` callback copies them onto `session`, so anywhere in the app
   `session.userId` / `session.roles` / `session.permissions` are available
   without an extra DB query.

## `SessionUser`

```ts
export type SessionUser = {
  userId: string;
  roles: string[];
  permissions: string[]; // flattened permission keys, e.g. ["admin.access", "hello.read"]
};
```

This type also augments next-auth's `Session` and `JWT` interfaces via
declaration merging (`packages/auth/src/types.ts`), so `session.permissions`
etc. are typed everywhere `next-auth` types are used.

## Adding sign-in providers

Add a new entry to the `providers` array in `packages/auth/src/options.ts`.
Keep the `jwt`/`session` callbacks as-is — they're what makes
roles/permissions available to `@repo/core-rbac` and `@repo/trpc`'s
`withPermission`.
