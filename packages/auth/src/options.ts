import { type NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@repo/db";
import { compare } from "bcryptjs";
import type { SessionUser } from "./types";
import { isLockedOut, recordFailure, recordSuccess } from "./rateLimit";
import { deriveRolesAndPermissions, loadRolesAndPermissions, rolesInclude } from "./permissions";

// No `adapter` here (see ROADMAP.md P8): with the JWT session strategy and
// a single Credentials provider, an adapter's Session/Account/
// VerificationToken tables are never read or written — NextAuth only calls
// adapter methods for database-session strategy or OAuth account linking,
// neither of which this app uses. Add one back if/when an OAuth provider
// is added.
export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },

  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const { email, password } = credentials ?? {};
        if (!email || !password) return null;

        // Keyed by email, not IP: this stops unlimited guesses against one
        // account (credential stuffing / brute force on a known email),
        // which is the attack ROADMAP.md P6 called out. It does not rate
        // limit an attacker spraying many different emails.
        const rateLimitKey = email.trim().toLowerCase();
        if (isLockedOut(rateLimitKey)) {
          throw new Error("TooManyAttempts");
        }

        const user = await prisma.user.findUnique({
          where: { email },
          include: rolesInclude,
        });

        if (!user?.passwordHash || !(await compare(password, user.passwordHash))) {
          recordFailure(rateLimitKey);
          return null;
        }
        recordSuccess(rateLimitKey);

        const { roles, permissions } = deriveRolesAndPermissions(user);

        return { id: user.id, name: user.name, email: user.email, roles, permissions };
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        // `user` is what authorize() returned above, which carries roles and
        // permissions; next-auth's own `User` type doesn't know about them.
        const authorized = user as typeof user & Partial<Pick<SessionUser, "roles" | "permissions">>;
        token.userId = user.id;
        token.roles = authorized.roles ?? [];
        token.permissions = authorized.permissions ?? [];
        return token;
      }

      // Re-read from the DB on every request instead of trusting the roles/
      // permissions baked into the token at sign-in (ROADMAP.md P5) — so
      // revoking a role/permission via admin-lite takes effect immediately
      // instead of only after the user logs out and back in. A deleted or
      // role-less user ends up with no permissions rather than stale ones.
      if (token.userId) {
        const fresh = await loadRolesAndPermissions(token.userId as string);
        token.roles = fresh?.roles ?? [];
        token.permissions = fresh?.permissions ?? [];
      }
      return token;
    },
    async session({ session, token }) {
      session.userId = token.userId as string;
      session.roles = token.roles as string[];
      session.permissions = token.permissions as string[];
      return session;
    },
  },
};