import { router, protectedProcedure } from "@repo/trpc";
import { db } from "@repo/db";
import { z } from "zod";

const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected a YYYY-MM-DD date key");

export const journalRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    return db.journalEntry.findMany({
      where: { ownerId: ctx.session.userId },
      orderBy: { date: "desc" },
    });
  }),

  // Returns null (not NOT_FOUND) for a date with no entry yet — that's the
  // normal state for most dates, not an error; the detail page shows a
  // compose form instead of an error state.
  byDate: protectedProcedure.input(z.object({ date: dateKeySchema })).query(async ({ input, ctx }) => {
    return db.journalEntry.findUnique({
      where: { ownerId_date: { ownerId: ctx.session.userId, date: input.date } },
    });
  }),

  save: protectedProcedure
    .input(z.object({ date: dateKeySchema, body: z.string().min(1) }))
    .mutation(async ({ input, ctx }) => {
      return db.journalEntry.upsert({
        where: { ownerId_date: { ownerId: ctx.session.userId, date: input.date } },
        create: { ownerId: ctx.session.userId, date: input.date, body: input.body },
        update: { body: input.body },
      });
    }),

  delete: protectedProcedure.input(z.object({ date: dateKeySchema })).mutation(async ({ input, ctx }) => {
    // deleteMany (not delete) scoped by ownerId+date: a no-op instead of a
    // NOT_FOUND crash if the entry was already deleted or never existed —
    // there's nothing sensitive to hide here (only the owner can reach
    // their own date key), so a silent no-op is simpler than the
    // NOT_FOUND-for-foreign-record convention plugin-tasks uses for ids.
    await db.journalEntry.deleteMany({
      where: { ownerId: ctx.session.userId, date: input.date },
    });
    return { success: true };
  }),
});

export type JournalRouter = typeof journalRouter;
