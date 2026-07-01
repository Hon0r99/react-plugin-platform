# `@repo/db`

Database package for the workspace. Built with [Prisma](https://www.prisma.io/) and PostgreSQL, includes RBAC schema and NextAuth models.

## Stack

- **Prisma 7** — ORM and migrations
- **PostgreSQL** — database
- **pg** — native PostgreSQL driver via `@prisma/adapter-pg`
- **bcryptjs** — password hashing

## Setup

Add `DATABASE_URL` to your `.env`:
```env
DATABASE_URL="postgresql://user:password@localhost:5432/mydb"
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

## Schema

**NextAuth models** — `User`, `Account`, `Session`, `VerificationToken`

**RBAC models:**

- `Role` — named role (e.g. `admin`, `viewer`)
- `Permission` — permission key (e.g. `admin.access`, `hello.read`)
- `UserRole` — many-to-many between users and roles
- `RolePermission` — many-to-many between roles and permissions

## Seeded accounts

| Email                | Password | Role   | Permissions granted |
|----------------------|----------|--------|----------------------|
| `admin@example.com`  | `admin`  | admin  | `hello.read`, `admin.access`, `admin.users.manage`, `admin.roles.manage`, `admin.permissions.manage` |
| `viewer@example.com` | `viewer` | viewer | `hello.read` |

The `admin` role has every `admin.*` permission, so the seeded admin account
can fully use `plugin-admin-lite`'s panel at `/admin` (create users, manage
roles/permissions), not just view it.

## Migrations
```bash
# Create a new migration
pnpm --filter @repo/db prisma migrate dev --name <migration-name>

# Apply migrations in production
pnpm --filter @repo/db prisma migrate deploy

# Open Prisma Studio
pnpm --filter @repo/db prisma studio
```