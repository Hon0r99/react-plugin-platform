import NextAuth, { type NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";

type AppUser = {
  id: string;
  name: string;
  email: string;
  roles: string[];
  permissions: string[];
};

// временно мок
const USERS: Record<string, AppUser & { password: string }> = {
  viewer: {
    id: "u_viewer",
    name: "Viewer",
    email: "viewer@example.com",
    password: "viewer",
    roles: ["viewer"],
    permissions: ["hello.read"],
  },
  admin: {
    id: "u_admin",
    name: "Admin",
    email: "admin@example.com",
    password: "admin",
    roles: ["admin"],
    permissions: ["hello.read", "admin.access"],
  },
};

export const authOptions: NextAuthOptions = {
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const username = credentials?.username;
        const password = credentials?.password;
        if (!username || !password) return null;

        const user = USERS[username];
        if (!user || user.password !== password) return null;

        const { password: _pw, ...safeUser } = user;
        return safeUser as any;
      },
    }),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.userId = (user as any).id;
        token.roles = (user as any).roles ?? [];
        token.permissions = (user as any).permissions ?? [];
      }
      return token;
    },
    async session({ session, token }) {
      (session as any).userId = token.userId;
      (session as any).roles = (token as any).roles ?? [];
      (session as any).permissions = (token as any).permissions ?? [];
      return session;
    },
  },
};

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };