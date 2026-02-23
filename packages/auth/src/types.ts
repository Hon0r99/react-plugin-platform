export type SessionUser = {
  userId: string;
  roles: string[];
  permissions: string[];
};

declare module "next-auth" {
  interface Session extends SessionUser {}
}

declare module "next-auth/jwt" {
  interface JWT extends SessionUser {}
}