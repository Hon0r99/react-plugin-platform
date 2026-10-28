import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { SessionUser } from "@repo/auth";
import type { EventEmitter } from "./events";

export type Context = {
  session: SessionUser | null;
  /**
   * Emits plugin events (ADR-005). The host always sets it, bound to the
   * plugin being called; tests may leave it out, which drops every event.
   */
  events?: EventEmitter;
};

const t = initTRPC.context<Context>().create({
  transformer: superjson,
});

export const router = t.router;
export const procedure = t.procedure;

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.session) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({ ctx: { session: ctx.session } });
});

export const withPermission = (permission: string) =>
  protectedProcedure.use(({ ctx, next }) => {
    if (!ctx.session.permissions.includes(permission)) {
      throw new TRPCError({ code: "FORBIDDEN" });
    }
    return next({ ctx });
  });