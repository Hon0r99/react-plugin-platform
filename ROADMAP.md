# Roadmap: plugin ideas & known problems

This document collects (a) candidate plugins to build next, (b) every
known problem in the project as of 2026-07-04, and (c) platform-level
evolution ideas (added 2026-10-28) — work on the host and contract itself
rather than another leaf plugin. Each plugin idea is chosen to
exercise a **pattern the existing plugins don't cover yet** — the platform's
value is proven by the variety of plugin shapes it can host, not by the
number of CRUD screens.

Existing plugins and the patterns they already demonstrate:

| Plugin        | Pattern it proves                                              |
|---------------|----------------------------------------------------------------|
| `hello`       | Minimal manifest: nav + route, no server                       |
| `admin-lite`  | Permission-gated CRUD over shared (platform) data              |
| `profile`     | `protectedProcedure` self-service on a single "me" resource    |
| `tasks`       | Private per-user record list + dashboard widget                |
| `habits`      | One-to-many child entity + server-computed aggregates          |
| `pomodoro`    | Server-anchored live state (no forms), server-verified timing  |
| `announcements` | Shared data, asymmetric permissions (open read, gated write) |

---

## Part 1 — Plugin ideas

Ordered roughly by (new pattern value ÷ effort). Each entry says what the
plugin is, which **new** pattern it adds, and a sketch of its data model and
permission story.

### 1. ✅ done. `plugin-announcements` — admin-posted announcements, visible to everyone

The first plugin with **shared, non-private data and an asymmetric
permission model**: everyone authenticated can *read*, only holders of
`announcements.manage` can *write*. Shipped as designed: `Announcement {
id, title, body, publishedAt, authorId }`; router's `list` is a bare
`protectedProcedure`, `create/update/delete` are `withPermission
("announcements.manage")`; the page hides compose/edit/delete client-side
for non-managers (defense in depth, not the actual gate — the router
enforces it regardless); a "latest announcement" widget on the dashboard.
Covered by `packages/plugin-announcements/src/router.test.ts` (read-for-
anyone, write-forbidden-without-permission, NOT_FOUND on missing id).

### 2. `plugin-polls` — polls with one vote per user

Shared data **written by many users under a uniqueness constraint** — a
pattern no plugin covers: concurrent writes, `@@unique([pollId, userId])`,
returning aggregated results while hiding individual votes.

- **Model**: `Poll { id, question, closesAt, createdById }`,
  `PollOption { id, pollId, label }`,
  `PollVote { pollId, optionId, userId, @@unique([pollId, userId]) }`.
- **Router**: `vote` handles the unique-violation race (catch → `CONFLICT`);
  `results` returns counts only (`groupBy`), never who voted for what.
- **Permissions**: create/close gated by `polls.manage`; voting open to any
  authenticated user.
- **Bonus**: a natural place to try **optimistic updates** with
  `@tanstack/react-query` (`onMutate`/rollback), which no plugin does yet.

### 3. `plugin-bookmarks` — link saver with tags

The first **many-to-many** relation (`Bookmark` ⇄ `Tag`) and the first
**filtered list query** (by tag, by text). `habits` proved one-to-many;
this proves the next relational shape plus a query-param-driven UI.

- **Model**: `Bookmark { id, url, title, note?, ownerId }`,
  `Tag { id, name, ownerId, @@unique([ownerId, name]) }`,
  join table `BookmarkTag`.
- **Router**: `list({ tag?, search? })`, `create` with tag upsert-by-name,
  `NOT_FOUND` for foreign records (same convention as `tasks`).
- **Effort**: small-medium; entirely within already-proven infrastructure.

### 4. `plugin-quotes` (or weather) — data from an external API, no database

The first **server router with no Prisma dependency at all**: the router
calls an external HTTP API server-side and caches the result. Proves that
"server logic" in this architecture isn't synonymous with "database", and
exercises response caching (in-memory TTL or `unstable_cache`).

- **Router**: `today` → `protectedProcedure` fetching from a public quotes
  API (or Open-Meteo), cached ~1h so a dashboard full of users doesn't
  hammer the upstream.
- **Why it matters**: also documents where API keys for plugins should live
  (host env → plugin router reads `process.env`), which is currently an
  unanswered question.
- **Effort**: tiny. Good "second plugin ever" tutorial candidate.

### 5. `plugin-expenses` — personal expense tracker with monthly aggregates

Private per-user data like `tasks`, but the interesting output is
**server-side aggregation over time buckets** (`groupBy` month/category,
sums) and the first **chart-shaped dashboard widget** instead of a count.

- **Model**: `Expense { id, amountCents Int, currency, category, spentAt,
  ownerId }` — amounts as integer cents (a pattern worth demonstrating
  correctly).
- **Router**: `summary({ months })` → per-month, per-category totals
  computed in Postgres, not in the client.
- **Effort**: medium (the widget/chart is most of it).

### 6. `plugin-feedback` — users submit feedback, admins triage it

A **two-sided workflow** across one table: a user sees and edits only their
own submissions (owner-scoped, like `tasks`), while `feedback.triage`
holders see *all* submissions and can change status
(`OPEN → PLANNED → DONE / REJECTED`). First plugin where the same router
serves two different audiences with different visibility over the same rows.

- **Model**: `Feedback { id, title, body, status, ownerId, createdAt }`.
- **Router**: `mine` (protected, owner-scoped) vs `all`/`setStatus`
  (permission-gated). The interesting part is being deliberate about which
  fields each side sees.
- **Effort**: small-medium.

### 7. `plugin-audit-log` — who did what, when (admin-only viewer)

A **cross-cutting platform concern**, not just another leaf feature: add an
opt-in `auditedProcedure`/middleware to `@repo/trpc` that records
`{ actorId, procedurePath, at, meta }`, adopt it in `admin-lite`'s
mutations, and ship a permission-gated viewer page. Proves the shared
`@repo/trpc` package can grow platform services that plugins opt into.

- **Model**: `AuditEntry { id, actorId, action, targetType?, targetId?,
  createdAt }` (+ index on `createdAt`).
- **Permissions**: `audit.read` for the viewer; writing happens implicitly
  via the middleware.
- **Effort**: medium; touches `@repo/trpc`, `@repo/db`, one new plugin, and
  `admin-lite` adoption. Do after P5 (JWT staleness) if you want the log to
  be truthful about *current* permissions.

### 8. `plugin-notes` — markdown notes with search

Private notes with **full-text search** — the first search box in the
platform (debounced query → Postgres `ILIKE` first, later `tsvector`), and
a natural markdown-rendering exercise for `@repo/ui`.

- **Model**: `Note { id, title, body, ownerId, updatedAt }`.
- **Router**: `search({ q })` owner-scoped; `list` recent-first.
- **Effort**: small for ILIKE; the `tsvector` + GIN-index upgrade is a good
  ADR-sized follow-up.

### 9. ✅ done. `plugin-journal` — daily journal with a per-entry page (`/journal/2026-07-04`)

Shipped together with the P9 routing-contract extension it was chosen to
force: `PluginRoute.path` can now contain `:segment` tokens, `resolveRoute`
matches them and returns extracted `params`, and `plugin-journal` is the
first (and so far only) plugin route to use one — `{ path:
"/journal/:date", component: JournalEntryPage }`. Model:
`JournalEntry { id, date (a "YYYY-MM-DD" string, not DateTime — see P16),
body, ownerId }`, `@@unique([ownerId, date])`. Router: `list` / `byDate`
(returns `null`, not `NOT_FOUND`, for a dateless day — that's the normal
case) / `save` (upsert) / `delete` (`deleteMany`, silent no-op if already
gone), all plain `protectedProcedure` — private per-user data like `tasks`,
no permission gate. A `JournalTodayWidget` dashboard card previews today's
entry. Covered by `packages/plugin-journal/src/router.test.ts` (ownership
scoping, malformed-date rejection, null-not-error for a missing entry,
delete idempotency).

### 10. `plugin-kanban` — drag-and-drop board columns

UI-heavy: **client-side reordering with persisted positions** (fractional
`position` keys or integer re-packing) and optimistic drag-and-drop. Could
extend `plugin-tasks` instead of being new — but a separate plugin keeps
`tasks` a clean minimal reference implementation.

- **Effort**: large (dnd accessibility, position semantics). Do late.

### Suggested order

1–4 first (each is small and proves a genuinely new pattern), then 6 → 5 →
8 → 7, with 9 whenever you're ready to extend the routing contract, and 10
last.

---

## Part 2 — Known problems

Severity: 🔴 broken/misleading today · 🟡 real limitation, hurts soon ·
⚪ cosmetic/debt.

### Tooling & process

- **P1 ✅ fixed.** ~~`pnpm typecheck` and `pnpm test` are silent no-ops~~ —
  every package now has `"typecheck": "tsc --noEmit"` (13 packages checked;
  `typescript-config` has no TS sources). Along the way this surfaced that
  `packages/trpc/tsconfig.json` was an **empty file** and `packages/auth`
  had no tsconfig at all — both fixed. `pnpm test` still executes 0 tasks
  because there are no tests (that's P2, still open).
- **P2 ✅ fixed.** ~~Zero automated tests~~ — `vitest` (catalog-pinned)
  is wired up per-package (`pnpm test` → `turbo run test`, now also run in
  CI). Covered: `packages/core-rbac/src/hasPermissions.ts`,
  `packages/auth` (login rate limit), `packages/plugin-habits/src/streaks.ts`
  (streak math over date keys, including the "today not checked in yet" edge
  case), the `@repo/trpc` guards (`protectedProcedure` → `UNAUTHORIZED`,
  `withPermission` → `UNAUTHORIZED` without a session and `FORBIDDEN`
  without the exact permission), and router-level tests (with a mocked
  `@repo/db`) for every plugin with a router: `admin-lite` (permission gate
  + pagination), `announcements`, `habits`, `journal`, `pomodoro`, `profile`
  (own-user scoping, email `CONFLICT`, password change incl. wrong/missing
  hash), `tasks`. Not covered (out of scope for P2): UI components and the
  host app.
- **P3 ✅ fixed.** ~~No CI~~ — `.github/workflows/ci.yml` now runs
  `pnpm install --frozen-lockfile` → `prisma generate` → `pnpm typecheck` →
  `pnpm lint` → `pnpm --filter web build` (the build step is what catches
  client/server bundling mistakes) on every push to `main` and every PR.
- **P4 🟢 mostly fixed.** ~~No `engines` / `.nvmrc`~~ — root `package.json`
  now declares `"engines": { "node": ">=20" }` and `.nvmrc` pins Node 24
  (CI uses it via `node-version-file`). Still open: scaffold boilerplate in
  root `package.json` (`"main": "index.js"`, empty description, `ISC`
  license).
- **P5b ✅ fixed.** ~~`lint` only exists in `apps/web`~~ — new shared
  `packages/eslint-config` (`base` for non-React packages, `react` for
  plugins and `@repo/ui`) mirrors the typescript-eslint and react-hooks
  rules `apps/web` gets from `eslint-config-next`; every package now has
  `"lint": "eslint ."` and an `eslint.config.mjs`, so `pnpm lint` (and CI)
  covers all 15 workspaces. Turning it on surfaced 8 errors, all fixed
  rather than suppressed: `(user as any)` casts and an unused import in
  `packages/auth/src/options.ts`, an unused `permissions` prop on
  admin-lite's `RoleFormDialog`, and `setState` inside `useEffect` (an
  extra render with stale values) in `ProfilePage.tsx` and
  `JournalEntryPage.tsx`, now synced during render instead. The only rule
  tweak: `no-empty-object-type` allows `interface X extends Y {}`, which
  next-auth module augmentation in `packages/auth/src/types.ts` needs.

### Auth & security

- **P5 🟢 fixed.** ~~Permissions are frozen into the JWT at sign-in~~ — the
  `jwt` callback (`packages/auth/src/options.ts`) now re-reads roles/
  permissions from the DB on every request (not just at sign-in), via a
  shared `loadRolesAndPermissions()` helper in the new
  `packages/auth/src/permissions.ts` (also used by `authorize()`, replacing
  the duplicated nested `include`). A role/permission revoked via
  admin-lite now takes effect on the user's very next request, no logout
  required; a deleted or role-less user ends up with zero permissions
  rather than stale ones. Chosen over a TTL cache or short-lived tokens
  since this app is single-instance and small-scale (see P17) — per-request
  DB reads are the simplest correct fix here.
- **P6 🟢 mostly fixed.** ~~No rate limiting or lockout on the credentials
  login~~ — `packages/auth/src/rateLimit.ts` locks an email out for 1
  minute after 5 consecutive failed attempts (in-memory, keyed by
  lowercased email); `authorize()` throws a distinct `TooManyAttempts`
  error the caller maps to a proper message in `LoginForm.tsx`. Verified
  live: 5 wrong-password attempts fail normally, the 6th is blocked, and
  the *correct* password is also rejected while locked (real lockout, not
  just "still guessing wrong"); an unrelated account logs in normally
  throughout. The expiry/reset math is covered by
  `packages/auth/src/rateLimit.test.ts` with fake timers. Known
  limitation, called out in the code: in-memory means it resets on
  restart and doesn't share state across instances — fine for this
  single-instance app, not for a real multi-instance deployment. Also
  keyed by email only, not IP, so it doesn't slow down an attacker
  spraying many different emails.
- **P7 🟢 fixed.** ~~Inconsistent bcrypt cost~~ — `BCRYPT_COST` now lives
  in `packages/db/src/password.ts` (re-exported from `@repo/db`) and is
  used by every `hash()` call site: `seed.ts` (was 10), admin-lite's
  `users.create`/`resetPassword`, and profile's `changePassword` (all
  were already 12, now share the constant instead of a repeated magic
  number). Lives in `@repo/db` rather than `@repo/auth` as originally
  suggested here — `@repo/auth` depends on `@repo/db`, and `seed.ts` is
  part of `@repo/db`, so putting it in `@repo/auth` would have made
  `packages/db` depend on its own dependent.
- **P8 🟢 fixed.** ~~`PrismaAdapter` is configured but effectively dead~~ —
  dropped rather than documented-as-staged: removed `adapter:
  PrismaAdapter(prisma)` from `packages/auth/src/options.ts`, the
  `@next-auth/prisma-adapter` dependency (`packages/auth`, `apps/web`), and
  the `Account`/`Session`/`VerificationToken` models + `User.accounts`/
  `User.sessions` relations from `schema.prisma` (migration
  `drop_unused_nextauth_adapter_tables`). Verified login and session
  contents (roles/permissions) unaffected — the JWT strategy never touched
  these tables to begin with. Add an adapter back if/when an OAuth provider
  is added; until then it's dead weight, not a staged feature.

### Host & architecture

- **P9 🟢 fixed.** ~~Routes are exact-match only~~ — `resolveRoute()`
  (`apps/web/src/core/plugins/resolve.ts`) now matches `path` against
  `pathname` segment-by-segment, treating a `:segment` token as a wildcard
  for exactly one path segment and returning the extracted params alongside
  the matched route. `PluginRoute.component` (`@repo/plugin-contract`) now
  takes a required `params: RouteParams` prop (`Record<string, string>`,
  `{}` for routes with no `:segment` tokens); both call sites
  (`[...slug]/page.tsx`, `SidebarNav.tsx`) updated for the new
  `{ route, params }` return shape. Built together with `plugin-journal`
  (see plugin idea #9) as the forcing function, per the original plan. Also
  closed the other half of P10's "still open" note along the way: route
  pages are now wrapped in `PluginRouteErrorBoundary`
  (`apps/web/src/core/shell/PluginRouteErrorBoundary.tsx`, same pattern as
  `WidgetErrorBoundary`), so a crashing route page no longer takes down the
  whole request.
- **P10 🟢 mostly fixed.** ~~One crashing dashboard widget takes down the
  whole `/` page~~ — `(shell)/page.tsx` now wraps each `plugins[].widgets`
  entry in `WidgetErrorBoundary` (a class component; error boundaries have
  no hook equivalent), so a crashing widget renders a small fallback card
  instead of a host-wide 500. Verified by throwing inside a widget and
  confirming the rest of the dashboard kept rendering. ~~Still open: the
  same argument applies to plugin route components~~ — also fixed, as part
  of P9's work: `[...slug]/page.tsx` now wraps `<Page />` in
  `PluginRouteErrorBoundary`.
- **P11 🟢 mostly fixed.** ~~Per-plugin API route files can silently
  drift~~ — `pnpm --filter web run check-api-routes`
  (`apps/web/scripts/check-api-routes.mjs`, now also a CI step) diffs
  `registry.ts` against `packages/plugin-*/package.json` `./router`
  exports, the `apps/web/src/app/api/trpc/<id>` folders, the `endpoint:`
  string inside each `route.ts`, and every `httpBatchLink({ url: ... })`
  in that plugin's source — catching both a missing route file and a
  mistyped URL segment on either side, plus an orphaned route folder left
  behind by a renamed or removed plugin. Verified by deliberately breaking
  each of those (missing route dir + orphaned dir, wrong `endpoint:`,
  wrong client `url:`) and confirming it was caught, then reverting.
  **Since E2 (ADR-003)** most of this drift can no longer happen: one
  dynamic route serves every plugin, keyed by manifest id, and plugins
  build their URL from a `PLUGIN_ID` constant. The script now only checks
  `registry.ts` ⇄ `server/routers.ts` and forbids hardcoded URLs and
  static folders under `api/trpc/`.
- **P12 ✅ fixed.** ~~`(session as any).permissions` casts~~ in
  `(shell)/page.tsx` and `[...slug]/page.tsx` removed — the
  `next-auth.d.ts` augmentation types `session.permissions` directly (they
  were also `eslint` errors once lint ran in CI). Two `(e: any)` handlers in
  `LoginForm.tsx` were fixed at the same time.
- **P13 🟢 mostly fixed.** ~~`SidebarNav` uses `<a>` instead of `next/link`~~
  — swapped to `next/link`, confirmed client-side transitions (no full
  reload) between plugin pages. Still open: the shell mixes inline `style`
  attributes with Tailwind (`(shell)/layout.tsx`, `SidebarNav.tsx`) —
  cosmetic, not a behavior bug.
- **P14 🟢 mostly fixed.** ~~Permission keys are not synced to the DB~~ —
  `pnpm --filter @repo/db run sync-permissions`
  (`packages/db/scripts/sync-permissions.ts`) statically scans every
  `packages/plugin-<name>/src` file for `withPermission("key")` calls
  (server-only, router.ts) and `requiredPermissions`/`permissions` array
  literals (client-safe, manifest.ts) and upserts a `Permission` row for
  each — a static text scan rather than a dynamic import, since router.ts
  needs `@repo/db` and manifest.ts pulls in React components neither of
  which should execute just to read a list of strings. It also flags (but
  doesn't delete) DB permissions no source file references anymore. Role
  *assignment* stays manual, which is correct — use the Admin panel. Still
  manual: remembering to *run* the script after adding a permission (no
  CI check wires this in yet).
- **P15 ⚪ Every plugin page and widget creates its own `QueryClient`.** By
  design (ADR-002) each plugin owns its provider, but on the dashboard this
  means N parallel QueryClients, and a plugin's widget and page don't share
  a cache. Fine at current scale; revisit if widgets multiply.

### Domain logic

- **P16 🟢 fixed.** ~~Day boundaries are timezone-naïve and mutually
  inconsistent~~ — standardized on one convention: **the server never
  computes "today" for itself; the client always supplies it**, sourced
  from the browser's local clock (not UTC, not the server's timezone).
  Concretely:
  - `plugin-habits`: `list` and `toggleCheckin` now take a required
    `today` (`"YYYY-MM-DD"`) input, computed client-side by the new
    `packages/plugin-habits/src/localDate.ts` (`todayLocalKey()`,
    `addLocalDays()`) and threaded into `computeStreaks(dates, today)` —
    which dropped its internal `new Date()` call entirely.
    `HeatmapGrid.tsx`'s 12-week grid now builds itself from that same
    local `today` prop instead of `streaks.ts`'s UTC-only `todayKey()`
    (removed — see below), fixing a second, client-side instance of the
    same bug (the grid used to mark "today" as a disabled future cell for
    anyone west of UTC in the evening).
  - `plugin-pomodoro`: `status` now takes a required `dayStart: Date`
    input — a real instant (the start of the caller's local calendar day),
    computed client-side by the new `packages/plugin-pomodoro/src/
    localDay.ts` (`startOfLocalDay()`) — and filters `completedAt` against
    `[dayStart, dayStart + 24h)` instead of `startOfUTCDay(new Date())`
    (removed).
  - `streaks.ts`'s UTC-only `toDateKey`/`addDays`/`dateKeyToDate` stay
    exactly as they were — they're calendar-math/formatting helpers over a
    *given* date, not "what time is it now", and remain correctly shared
    between router and client for that purpose. Only the two `new Date()`
    "what day is it" call sites (`todayKey()` in streaks.ts, `startOfUTCDay`
    in pomodoro's router) were removed.
  - Verified live: created a habit, checked it in for today (accepted),
    attempted a checkin for the following day (rejected with
    `BAD_REQUEST`, no DB write), confirmed `list` reports a 1-day streak,
    and confirmed pomodoro's `status` computes `completedToday` from a
    client-supplied `dayStart` rather than server time. Covered by updated
    `packages/plugin-habits/src/streaks.test.ts` (now takes `today` as a
    plain argument, no fake timers needed), new
    `packages/plugin-habits/src/router.test.ts`, and a new `status`
    describe block in `packages/plugin-pomodoro/src/router.test.ts`.
- **P17 🟢 fixed.** ~~No pagination anywhere~~ — addressed per call site
  rather than with one generic mechanism, since "unbounded" meant different
  things in each place:
  - `admin-lite` `users.list` and `plugin-journal` `list` are genuine flat
    lists with no natural row cap, so they got real offset pagination —
    `{ page }` in, `{ items, totalCount, page, pageSize }` out (`page`
    1-indexed, `pageSize` 20, first pagination convention in this
    codebase). `UsersTab.tsx` and `JournalListPage.tsx` got matching
    Prev/Next controls; both default to page 1 when `page` is omitted, so
    no existing caller broke.
  - `plugin-tasks` `list` feeds a 3-column kanban board, where paginating
    each column independently is an awkward UX for little benefit at this
    scale — just capped with `take: 200`, ordered soonest-due-first so the
    most relevant tasks survive the cap. No UI change.
  - `plugin-habits` `list`'s real problem wasn't the habit rows (there are
    never many) but the *checkins* included per habit — unbounded full
    history. It now takes a `days` input (`1–86`, default `86`, covers the
    12-week/84-day heatmap grid plus a couple of days of slack) and only
    fetches checkins within that window; `computeStreaks`' "best streak"
    is therefore "best within the window," not all-time — a deliberate,
    documented accuracy/performance trade-off rather than an oversight.
  - Verified live (curl against a real session): `users.list`/`journal.list`
    both default correctly to page 1 with no input, an out-of-range page
    returns an empty `items` array with the correct `totalCount` (no
    crash), and `habits.list` still works unchanged for callers that don't
    pass `days`. Covered by new/updated tests in
    `packages/plugin-admin-lite` (none existed before — this router's
    first test file), `packages/plugin-journal/src/router.test.ts`, and
    `packages/plugin-habits/src/router.test.ts`.

### Documentation (fixed in this pass)

- ~~README seed-accounts table claimed the accounts can only access
  `/hello` / `/admin`, ignoring the four newer any-authenticated-user
  plugins~~ — fixed.
- ~~`docs/PLUGINS.md` field reference still said a plugin's `id` is "the key
  under which a server router is mounted in `appRouter`" — the merged
  `appRouter` was removed by ADR-002~~ — fixed.
- ~~README presented `pnpm typecheck` as a verification step without noting
  it currently runs 0 tasks~~ — a warning box now points at P1.

---

## Part 3 — Platform evolution

Part 1 grows the platform *sideways* (more plugin shapes). This part grows
it *up*: today the platform is fully static — every plugin is hard-wired in
three places (`apps/web/package.json`, `apps/web/src/core/plugins/registry.ts`,
and its own `apps/web/src/app/api/trpc/<id>/[...trpc]/route.ts`), and the
host knows nothing about plugins at runtime. The items below turn "a
Next.js app with plugin folders" into an actual plugin platform, then add
the backend, quality and production skills the codebase doesn't exercise
yet.

IDs use an `E` prefix (evolution) so they don't collide with `P` (problems).

### A. Platform core — highest value

#### E1. ✅ done. Plugin generator (`pnpm gen plugin`)

Shipped on `turbo gen` (`@turbo/gen`, root devDependency):
`turbo/generators/config.ts` + Handlebars templates in
`turbo/generators/templates/plugin/`. Prompts: id (validated kebab-case,
rejected if reserved or already used by any plugin), name, router y/n,
widget y/n, optional permission key. Writes the package (manifest, page,
`id.ts`; with a router also `router.ts` with a `ping` procedure, its
vitest test, `client.ts` and a provider; optionally a widget), patches
`registry.ts`, `server/routers.ts` and `apps/web/package.json` via Plop
`modify` actions plus one custom action, then runs `pnpm install`.
Verified by generating a full variant (router + widget + permission) and a
bare one: typecheck/lint/test/`check-api-routes`/build all green, the page
showed `Forbidden` and the API 403 until the permission was assigned, then
the page, widget and `ping` worked; invalid/duplicate ids were rejected
with nothing written. Both throwaway plugins were then removed.

Original plan:

Adding a plugin today is a manual checklist (package skeleton, manifest,
router, tests, eslint/tsconfig, registry entry, API route folder, web
dependency, `sync-permissions`). Automate it with `turbo gen` (Plop-based)
or a small custom CLI.

- **Output**: `packages/plugin-<name>` with manifest, optional router,
  a router test, README; registry + `apps/web/package.json` patched.
- **Learn**: dev tooling, codegen/templates, AST-safe file patching.
- **Effort**: small. Pairs naturally with E2 (fewer files to generate).

#### E2. ✅ done. One dynamic tRPC endpoint instead of a folder per plugin

Shipped as [ADR-003](docs/adr/ADR-003-single-dynamic-trpc-route.md):
`apps/web/src/app/api/trpc/[plugin]/[...trpc]/route.ts` dispatches via
`pluginRouters` (a `Map` built in `apps/web/src/server/routers.ts` from
`[manifest, router]` pairs, so the key is always `manifest.id`); unknown
ids — including `__proto__` — get a JSON 404. Each plugin defines
`PLUGIN_ID` in `src/id.ts` and builds its client URL with
`pluginTrpcUrl(PLUGIN_ID)` from `@repo/plugin-contract`. The seven
per-plugin route files are gone. Verified live: one query per plugin
returns 200 through the new route, a create/delete mutation round-trips,
anonymous calls get 401.

Original plan:

Replace the N `api/trpc/<id>/[...trpc]/route.ts` files with a single
`api/trpc/[plugin]/[...trpc]/route.ts` that looks up the router in a
server-only router registry (`id → router`) and 404s for unknown ids.

- **Why**: removes the whole bug class P11 guards against; the
  `check-api-routes` script shrinks to "every manifest with a router has a
  registry entry" or disappears.
- **Deliverable**: ADR-003 (supersedes the routing part of ADR-002 — still
  one router per plugin, just one route file).
- **Effort**: small-medium.

#### E3. ✅ done. Runtime enable/disable of plugins

Shipped with E4 as [ADR-004](docs/adr/ADR-004-plugin-lifecycle-and-settings.md):
a `PluginInstallation { pluginId, enabled, roles[] }` table (no row =
enabled for everyone), managed from a new Plugins tab in admin-lite
(`admin.plugins.manage`). admin-lite's router is now a factory,
`createAdminRouter(catalog)`, fed by the host from its registry. The host
filters the sidebar, dashboard widgets and plugin pages (a "turned off"
notice), and the dynamic tRPC route fails every call with `FORBIDDEN`.
`alwaysEnabled` on the manifest exempts admin-lite. Decided: a disabled
plugin's data is kept; an open page fails on its next API call and shows
the notice on the next navigation; a role that restricts a plugin can't
be deleted. New package `@repo/core-plugins` holds the server-side
checks. Verified live: disabling Tasks removed it from the nav and
dashboard, `/tasks` showed the notice, its API returned 403 while other
plugins kept working; restricting Hello to `viewer` hid it from the admin.

Original plan:

A `PluginInstallation { pluginId, enabled, enabledForRoleIds? }` table
managed from `admin-lite`. The host filters `plugins` by it (nav, routes,
widgets) and the E2 endpoint refuses calls to disabled plugins.

- **Why**: first time the host has a plugin *lifecycle* (installed /
  enabled / disabled) instead of a compile-time list. Turning a plugin off
  must not require a deploy.
- **Edge cases worth deciding explicitly**: is a disabled plugin's data
  kept? what happens to an open page when its plugin is disabled?
- **Effort**: medium.

#### E4. ✅ done. Schema-driven plugin settings

Shipped in [ADR-004](docs/adr/ADR-004-plugin-lifecycle-and-settings.md):
`settings: z.object({...})` on the manifest (flat, every field defaulted),
stored in `PluginSetting { pluginId, scope: "global" | userId, values }`.
Values resolve per field (user → admin global default → schema default),
each stored value re-validated on read so a schema change never breaks a
plugin; rows hold only overrides. The host renders the form on
`/settings` from the schema (`z.toJSONSchema` → `describeSettings`) and
saves via server actions; admins with `admin.plugins.manage` also edit the
defaults for everyone. Plugins read values with `getPluginSettings`.
Demo: Pomodoro's focus/break lengths, applied server-side when a session
starts. Verified live: a global 30/10 showed up for the admin, a personal
50 overrode only the focus length (stored row: `{"workMinutes": 50}`),
and the Pomodoro API returned 50/10.

Original plan:

A plugin declares `settings: z.object({...})` in its manifest; the host
stores values (`PluginSetting { pluginId, scope: "global" | userId, json }`)
and auto-renders a settings form from the schema. Examples: pomodoro
durations, habits week start, tasks default column.

- **Learn**: contract design — what goes into the manifest, validation
  on read (stored JSON may predate a schema change), schema migrations.
- **Effort**: medium.

#### E5. ✅ done. Plugin-to-plugin communication

Shipped as [ADR-005](docs/adr/ADR-005-plugin-communication.md).
**Events**: `defineEvent(name, version, schema)` / `defineListener` in
`@repo/trpc`, emitted with `ctx.events.emit(...)`; an in-process bus
(`apps/web/src/server/events.ts`) awaits listeners, validates the payload
against the emitter's schema and each listener's own copy of it, logs a
throwing or slow listener without failing the emitter, skips listeners of
plugins disabled for the user, and lets a plugin emit only `<its id>.*`.
**Slots**: `slots` / `contributions` on the manifest; the host renders a
page's slot contents on the server and hands them over through
`SlotProvider`; plugins render `<Slot name>` from
`@repo/plugin-contract/slots`. **Dependencies**: `dependsOn` semver ranges,
checked with the rest of the plugin graph by `checkPluginGraph` in
`instrumentation.ts`, so an incompatible registry stops the server.
Demo: a task titled `... #running` moving into DONE checks in every habit
with task tag `running` (new `Habit.taskTag`), and Profile shows Habits'
streaks card through its `profile.sections` slot. Verified live: the
check-in appeared after completing the task; with Habits switched off the
card vanished from Profile and completing the task checked nothing in;
`dependsOn: { tasks: "^2.0.0" }` stopped `next dev` with
`habits depends on tasks ^2.0.0, but tasks is 1.0.0`.

Original plan:

Plugins must cooperate without importing each other.

- **Event bus**: a typed `emit("tasks.completed", payload)` /
  `on(...)` provided by `@repo/trpc` (server-side, in-process to start).
  Demo: completing a task tagged with a habit checks in that habit.
- **Slots / extension points**: a plugin declares a slot
  (`"profile.sections"`), others contribute components to it.
- **Dependencies**: `dependsOn: { "tasks": "^1.0.0" }` in the manifest,
  checked by the host at startup (semver).
- **Learn**: the central problem of plugin architectures — coupling
  without dependencies; event naming/versioning; failure isolation (a
  throwing listener must not break the emitter).
- **Effort**: medium-large. Write an ADR first.

#### E6. Externally loaded plugins (final boss)

Load a plugin at runtime from a separately built and deployed bundle
(Module Federation or remote ESM + import maps), optionally isolated in a
sandboxed iframe with a `postMessage` API. This is how VS Code, Grafana
and Backstage work.

- **Hard questions**: shared React instance, contract versioning across
  deploys, trust and sandboxing of third-party code, server-side code for
  external plugins.
- **Effort**: large. Only after E2–E5.

### B. Deeper RBAC

#### E7. Resource-level permissions (sharing)

Today permissions are global (`notes.read`). Add per-record grants —
"share this note/board with user X, read-only" — a ReBAC model in the
spirit of Google Zanzibar: `Grant { resourceType, resourceId, subjectId,
relation }` plus a `can(user, relation, resource)` helper in
`@repo/core-rbac`.

- **Effort**: medium-large. `plugin-notes` (Part 1 #8) is a good host.

#### E8. Multi-tenancy (workspaces)

Organizations/workspaces with membership, roles scoped per workspace, and
data isolation (every owner-scoped query also scoped by `workspaceId`).

- **Effort**: large; touches every router. Worth an ADR on isolation
  strategy (column vs schema vs database per tenant).

### C. Backend capabilities not exercised yet

- **E9. Realtime** — tRPC subscriptions over SSE/WebSocket. Candidates: a
  notifications plugin, live announcements, collaborative kanban (Part 1
  #10). Medium.
- **E10. Background jobs** — a queue (pg-boss keeps it on Postgres; BullMQ
  needs Redis) plus scheduled jobs: habit reminders, weekly email digest.
  Medium.
- **E11. Shared rate-limit store** — move the P6 limiter to Redis so it
  survives restarts and works across instances; also add per-IP limiting.
  Small once Redis exists.

### D. Quality

- **E12. E2E tests with Playwright** — UI and the host have no tests at all
  (see P2). Start with login → permission-filtered nav → one plugin flow,
  run in CI. Medium.
- **E13. Integration tests against real Postgres** — testcontainers instead
  of the mocked `@repo/db`, at least for the trickiest routers (unique
  constraints, pagination). Medium.
- **E14. Bundle hygiene** — lazy-load plugin routes/widgets, run a bundle
  analyzer, and verify a user without access to a plugin doesn't download
  its code. Small-medium.

### E. Production

- **E15. Docker image + deploy** (Fly.io / Railway) with a public demo
  link in the README. Small-medium.
- **E16. Observability** — structured logging, Sentry, OpenTelemetry
  traces for tRPC calls, a health-check endpoint. Medium.
- **E17. OAuth (GitHub) and 2FA** — re-adds an adapter (see P8) for a
  real reason. Medium.

### Suggested order

1. **E1 + E2** — quick, removes manual toil and a bug class.
2. **E3 + E4** — the platform gains a runtime plugin lifecycle.
3. **E5** — plugins start cooperating.
4. **E12 + E15** — tests on the real UI and a live demo.
5. **E6** — when ready for a serious challenge.

B–E items fit in between as interest dictates; E7 pairs well with
`plugin-notes`, E9 with `plugin-kanban`.
