import { router, protectedProcedure } from "@repo/trpc";
import { db } from "@repo/db";
import { z } from "zod";

const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected a YYYY-MM-DD date key");

// Offset pagination (ROADMAP.md P17 — `list` was an unbounded `findMany`
// that would eventually load a user's entire journal on every visit).
// `page` is 1-indexed; the whole input is optional so existing no-arg
// callers still default to page 1.
const PAGE_SIZE = 20;
const listInputSchema = z.object({ page: z.number().int().min(1).default(1) }).default({ page: 1 });

export const journalRouter = router({
  list: protectedProcedure.input(listInputSchema).query(async ({ ctx, input }) => {
    const [items, totalCount] = await Promise.all([
      db.journalEntry.findMany({
        where: { ownerId: ctx.session.userId },
        orderBy: { date: "desc" },
        skip: (input.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      db.journalEntry.count({ where: { ownerId: ctx.session.userId } }),
    ]);
    return { items, totalCount, page: input.page, pageSize: PAGE_SIZE };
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
