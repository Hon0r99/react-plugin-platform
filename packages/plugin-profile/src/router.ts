import { router, protectedProcedure } from "@repo/trpc";
import { db, BCRYPT_COST } from "@repo/db";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { compare, hash } from "bcryptjs";

export const profileRouter = router({
  me: protectedProcedure.query(async ({ ctx }) => {
    const user = await db.user.findUnique({
      where: { id: ctx.session.userId },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        roles: {
          select: {
            role: {
              select: { id: true, name: true },
            },
          },
        },
      },
    });
    if (!user) throw new TRPCError({ code: "NOT_FOUND" });
    return user;
  }),

  updateProfile: protectedProcedure
    .input(z.object({ name: z.string().min(1), email: z.string().email() }))
    .mutation(async ({ input, ctx }) => {
      const existing = await db.user.findUnique({ where: { email: input.email } });
      if (existing && existing.id !== ctx.session.userId) {
        throw new TRPCError({ code: "CONFLICT", message: "Email already in use" });
      }

      return db.user.update({
        where: { id: ctx.session.userId },
        data: { name: input.name, email: input.email },
      });
    }),

  changePassword: protectedProcedure
    .input(
      z.object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(8),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const user = await db.user.findUnique({ where: { id: ctx.session.userId } });
      if (!user?.passwordHash || !(await compare(input.currentPassword, user.passwordHash))) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Current password is incorrect" });
      }

      const passwordHash = await hash(input.newPassword, BCRYPT_COST);
      await db.user.update({
        where: { id: ctx.session.userId },
        data: { passwordHash },
      });
      return { success: true };
    }),
});

export type ProfileRouter = typeof profileRouter;
