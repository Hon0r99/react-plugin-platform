# `@repo/db`

Database package for the workspace. Built with [Prisma](https://www.prisma.io/) and PostgreSQL. Holds the schema
for users, RBAC and every plugin's own models, the seed script, and the
`sync-permissions` script.

## Stack

- **Prisma 7** — ORM and migrations
- **PostgreSQL** — database
- **pg** — native PostgreSQL driver via `@prisma/adapter-pg`
- **bcryptjs** — password hashing

## Setup

Add `DATABASE_URL` to `packages/db/.env.local` (this is the file
`prisma.config.ts` loads):
```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/plugin_platform"
```

Run migrations:
```bash
pnpm --filter @repo/db prisma migrate dev
```

Seed the database:
```bash
pnpm --filter @repo/db prisma db seed
```

## Usage

Add the package to your app:
```json
{
  "dependencies": {
    "@repo/db": "workspace:*"
  }
}
```

Import the Prisma client:
```ts
import { prisma } from "@repo/db";

const users = await prisma.user.findMany();
```

Import generated Prisma types:
```ts
import type { User, Role, Permission } from "@repo/db";
```

Hash passwords with the shared cost factor — every `hash()` call site
(seed, admin-lite, profile) uses it, so don't hardcode a number
(ROADMAP.md P7):
```ts
import { hash } from "bcryptjs";
import { BCRYPT_COST } from "@repo/db";

const passwordHash = await hash(password, BCRYPT_COST);
```

## Schema

**`User`** — `email`, `name`, `passwordHash`. There are no NextAuth adapter
tables (`Account` / `Session` / `VerificationToken`): sessions are JWTs, so
those tables were never used and were dropped (ROADMAP.md P8, migration
`drop_unused_nextauth_adapter_tables`). Add them back only together with an
OAuth provider.

**RBAC models:**

- `Role` — named role (e.g. `admin`, `viewer`)
- `Permission` — permission key (e.g. `admin.access`, `hello.read`)
- `UserRole` — many-to-many between users and roles
- `RolePermission` — many-to-many between roles and permissions

**Plugin models** — each owned by the plugin of the same name, see its
README for details:

| Model(s)                        | Plugin                     |
|---------------------------------|----------------------------|
| `Task`, `TaskStatus`            | `plugin-tasks`             |
| `Habit`, `HabitCheckin`         | `plugin-habits`            |
| `PomodoroSession`, `PomodoroPhase` | `plugin-pomodoro`       |
| `Announcement`                  | `plugin-announcements`     |
| `JournalEntry`                  | `plugin-journal`           |

## Seeded accounts

| Email                | Password | Role   | Permissions granted |
|----------------------|----------|--------|----------------------|
| `admin@example.com`  | `admin`  | admin  | `hello.read`, `admin.access`, `admin.users.manage`, `admin.roles.manage`, `admin.permissions.manage`, `announcements.manage` |
| `viewer@example.com` | `viewer` | viewer | `hello.read` |

The `admin` role has every `admin.*` permission, so the seeded admin account
can fully use `plugin-admin-lite`'s panel at `/admin` (create users, manage
roles/permissions), not just view it, and post announcements.

Plugins whose routes have no `requiredPermissions` (profile, tasks, habits,
pomodoro, journal) and reading announcements work for both accounts.

## Syncing permission keys (`sync-permissions`)

```bash
pnpm --filter @repo/db run sync-permissions
```

Statically scans every `packages/plugin-*/src` file for
`withPermission("key")` calls and `requiredPermissions` / `permissions`
array literals, and upserts a `Permission` row for each key it finds
(ROADMAP.md P14). It also lists DB permissions that no source file
references anymore, but does not delete them. It does **not** assign
permissions to roles — do that in the Admin panel (`/admin`) or in
`prisma/seed.ts`. Run it after adding a new permission key to a plugin.

## Migrations
```bash
# Create a new migration
pnpm --filter @repo/db prisma migrate dev --name <migration-name>

# Apply migrations in production
pnpm --filter @repo/db prisma migrate deploy

# Open Prisma Studio
pnpm --filter @repo/db prisma studio
```
