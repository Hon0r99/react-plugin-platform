import { type NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { prisma } from "@repo/db";
import { compare } from "bcryptjs";
import type { SessionUser } from "./types";
import { isLockedOut, recordFailure, recordSuccess } from "./rateLimit";

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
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
          include: {
            roles: {
              include: {
                role: {
                  include: {
                    permissions: { include: { permission: true } },
                  },
                },
              },
            },
          },
        });

        if (!user?.passwordHash || !(await compare(password, user.passwordHash))) {
          recordFailure(rateLimitKey);
          return null;
        }
        recordSuccess(rateLimitKey);

        const roles = user.roles.map(ur => ur.role.name);
        const permissions = user.roles.flatMap(ur =>
          ur.role.permissions.map(rp => rp.permission.key)
        );

        return { id: user.id, name: user.name, email: user.email, roles, permissions };
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.roles = (user as any).roles ?? [];
        token.permissions = (user as any).permissions ?? [];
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