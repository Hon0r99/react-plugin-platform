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

1. `Credentials` provider (`authorize()` in `src/options.ts`) first checks
   the login rate limit (see below); a locked-out email is rejected with
   `TooManyAttempts` before the database is touched.
2. It looks up the user by email in `@repo/db` and compares the password
   against `passwordHash` with `bcryptjs`. A wrong password counts as a
   failed attempt; a correct one clears the counter.
3. On success, it loads the user's roles and flattens their permissions
   (`deriveRolesAndPermissions()` in `src/permissions.ts`) into
   `{ id, name, email, roles, permissions }`.
4. The `jwt` callback copies `userId`/`roles`/`permissions` onto the token.
5. The `session` callback copies them onto `session`, so anywhere in the app
   `session.userId` / `session.roles` / `session.permissions` are available.

There is no NextAuth `adapter`: with JWT sessions and only a Credentials
provider, adapter tables are never used (ROADMAP.md P8). Add one back only
together with an OAuth provider.

## Permissions are re-read on every request

After sign-in, the `jwt` callback does **not** trust the roles/permissions
stored in the token. On every request it calls
`loadRolesAndPermissions(userId)` and overwrites them with what the
database says now (ROADMAP.md P5). So:

- a role or permission revoked in the Admin panel takes effect on the
  user's next request, without logging out;
- a deleted user, or one with no roles, gets an empty permission list
  instead of stale permissions.

The cost is one extra DB query per authenticated request — fine for this
single-instance, small-scale app. If that ever matters, replace it with a
short TTL cache, not by going back to sign-in-only reads.

## Login rate limiting

`src/rateLimit.ts` locks an email out for **1 minute after 5 consecutive
failed attempts** (ROADMAP.md P6). While locked, even the correct password
is rejected. `authorize()` throws `Error("TooManyAttempts")`, which
`apps/web/src/app/login/ui/LoginForm.tsx` maps to a user-facing message.

Limitations, by design for this app:

- **In-memory** — resets on server restart and isn't shared between
  instances. A multi-instance deployment needs a shared store (e.g. Redis).
- **Keyed by lowercased email, not IP** — stops brute force against one
  account, but not an attacker trying many different emails.

Covered by `src/rateLimit.test.ts` (vitest, fake timers):

```bash
pnpm --filter @repo/auth test
```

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
`withPermission`. An OAuth provider will also need a NextAuth adapter and
its tables back in `schema.prisma` (see above).
