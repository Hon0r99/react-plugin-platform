# `@repo/plugin-profile`

Self-service account page: any authenticated user can view/edit their own
name and email and change their own password — no admin permission
required. Use this as the reference for a plugin whose server router is
guarded by `protectedProcedure` (any session) rather than
`withPermission(...)` (a specific permission).

## Structure

```
src/
  manifest.ts     # PluginManifest — nav + route. No requiredPermissions.
  router.ts        # tRPC router (me / updateProfile / changePassword). Server-only.
  client.ts         # Typed tRPC React client for router.ts. Client-safe.
  ProfilePage.tsx    # /profile route: sets up QueryClient + trpc.Provider, renders the forms
  id.ts              # PLUGIN_ID and PROFILE_SECTIONS_SLOT
```

Declares the slot `profile.sections` (ADR-005): other plugins add cards
between Details and Password through `contributions` in their manifests,
e.g. Habits' streaks. Profile renders `<Slot name={PROFILE_SECTIONS_SLOT} />`
and never knows who contributed.

Same three-entry-point `exports` map as `plugin-admin-lite`
(`.` / `./router` / `./client`), served at its own endpoint,
`/api/trpc/profile` — see
[Architecture → why each plugin gets its own endpoint](../../README.md#why-each-plugin-gets-its-own-trpc-endpoint-and-client-not-one-merged-approuter)
for why there's no shared router between plugins.

## Server router (`profileRouter`)

All three procedures use `protectedProcedure` (from `@repo/trpc`), not
`withPermission` — any logged-in user may manage their own account,
regardless of role:

- `me` — the current user's `id`, `name`, `email`, `createdAt`, `roles`.
- `updateProfile({ name, email })` — updates the current user only
  (`ctx.session.userId`, never a `userId` from input). Throws `CONFLICT` if
  the email is already used by a different user.
- `changePassword({ currentPassword, newPassword })` — verifies
  `currentPassword` against the stored hash before allowing the change
  (unlike `plugin-admin-lite`'s `resetPassword`, which is a privileged
  action that doesn't need to know the old password). Throws `BAD_REQUEST`
  if the current password doesn't match.

## Why no permission is required

The route has no `requiredPermissions`, and `hasPermissions(granted,
undefined)` returns `true` for any session (see `@repo/core-rbac`) — so the
"Profile" nav item and route are visible to every authenticated user, not
filtered by role. This is intentional: managing your own account isn't an
RBAC-gated capability.

## Tests

```bash
pnpm --filter @repo/plugin-profile test
```

`router.test.ts` mocks `@repo/db` and covers: `UNAUTHORIZED` without a
session, `me` scoped to the session user (and never selecting
`passwordHash`), `updateProfile` email `CONFLICT` with another user, and
`changePassword` (new hash stored, wrong or missing current hash →
`BAD_REQUEST`, min length 8).

## Registration

Registered in `apps/web/src/core/plugins/registry.ts` (client-safe
manifest) and `apps/web/src/server/routers.ts`
(server router), plus `"@repo/plugin-profile": "workspace:*"` in
`apps/web/package.json`.
