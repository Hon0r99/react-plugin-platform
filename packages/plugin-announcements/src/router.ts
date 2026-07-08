import { router, protectedProcedure, withPermission } from "@repo/trpc";
import { db } from "@repo/db";
import { z } from "zod";
import { TRPCError } from "@trpc/server";

export const announcementsRouter = router({
  // Every authenticated user can read — this is shared, non-private data.
  list: protectedProcedure.query(async () => {
    return db.announcement.findMany({
      orderBy: { publishedAt: "desc" },
      include: { author: { select: { id: true, name: true } } },
    });
  }),

  // Only announcements.manage holders can write.
  create: withPermission("announcements.manage")
    .input(
      z.object({
        title: z.string().min(1),
        body: z.string().min(1),
      })
    )
    .mutation(async ({ input, ctx }) => {
      return db.announcement.create({
        data: { ...input, authorId: ctx.session.userId },
      });
    }),

  update: withPermission("announcements.manage")
    .input(
      z.object({
        id: z.string(),
        title: z.string().min(1),
        body: z.string().min(1),
      })
    )
    .mutation(async ({ input: { id, ...data } }) => {
      const announcement = await db.announcement.findUnique({ where: { id } });
      if (!announcement) throw new TRPCError({ code: "NOT_FOUND" });
      return db.announcement.update({ where: { id }, data });
    }),

  delete: withPermission("announcements.manage")
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input }) => {
      const announcement = await db.announcement.findUnique({ where: { id: input.id } });
      if (!announcement) throw new TRPCError({ code: "NOT_FOUND" });
      return db.announcement.delete({ where: { id: input.id } });
    }),
});

export type AnnouncementsRouter = typeof announcementsRouter;
