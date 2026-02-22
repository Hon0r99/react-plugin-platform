import "next-auth";

declare module "next-auth" {
  interface Session {
    userId: string;
    roles: string[];
    permissions: string[];
  }
}