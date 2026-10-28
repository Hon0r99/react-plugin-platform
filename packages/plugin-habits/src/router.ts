import { router, protectedProcedure } from "@repo/trpc";
import { db } from "@repo/db";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { addDays, computeStreaks, dateKeyToDate, toDateKey } from "./streaks";

const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");

// Bounds how far back `list` looks for checkins (ROADMAP.md P17 — loading
// a habit's entire history is an unbounded query that only gets worse with
// real data). 86 days covers the 12-week (84-day) heatmap grid plus a
// couple of days of slack; "best streak" is therefore "best within this
// window", not all-time — a deliberate accuracy/performance trade-off, not
// an oversight.
const MAX_HISTORY_DAYS = 86;
// Stored without "#", lowercased -- the same form plugin-tasks puts in its
// event's `tags`. Empty string clears it.
const taskTagSchema = z
  .string()
  .trim()
  .transform(tag => tag.replace(/^#/, "").toLowerCase())
  .pipe(z.union([z.literal(""), z.string().regex(/^[\p{L}\p{N}_-]+$/u, "Letters, digits, - and _ only")]))
  .transform(tag => tag || null)
  .optional();
const historyDaysSchema = z.number().int().min(1).max(MAX_HISTORY_DAYS).default(MAX_HISTORY_DAYS);

async function requireOwnHabit(id: string, userId: string) {
  const habit = await db.habit.findUnique({ where: { id } });
  // NOT_FOUND (not FORBIDDEN) for a habit that exists but belongs to
  // someone else — never reveals that the id belongs to another user.
  if (!habit || habit.ownerId !== userId) throw new TRPCError({ code: "NOT_FOUND" });
  return habit;
}

export const habitsRouter = router({
  // `today` is the client's own local date key (see plugin-habits/src/
  // localDate.ts) — the router never asks its own clock what day it is
  // (ROADMAP.md P16), so streak math always agrees with what the caller
  // sees on screen, regardless of server timezone.
  list: protectedProcedure
    .input(z.object({ today: dateKeySchema, days: historyDaysSchema }))
    .query(async ({ ctx, input }) => {
      const cutoff = addDays(dateKeyToDate(input.today), -input.days);
      const habits = await db.habit.findMany({
        where: { ownerId: ctx.session.userId },
        include: { checkins: { where: { date: { gte: cutoff } }, select: { date: true } } },
        orderBy: { createdAt: "asc" },
      });

      return habits.map(({ checkins, ...habit }) => {
        const dates = checkins.map(c => c.date);
        const streaks = computeStreaks(dates, input.today);
        return {
          ...habit,
          checkinDates: dates.map(toDateKey),
          currentStreak: streaks.current,
          bestStreak: streaks.best,
        };
      });
    }),

  create: protectedProcedure
    .input(z.object({ name: z.string().min(1), description: z.string().optional(), taskTag: taskTagSchema }))
    .mutation(async ({ input, ctx }) => {
      return db.habit.create({ data: { ...input, ownerId: ctx.session.userId } });
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1),
        description: z.string().optional(),
        taskTag: taskTagSchema,
      })
    )
    .mutation(async ({ input: { id, ...data }, ctx }) => {
      await requireOwnHabit(id, ctx.session.userId);
      return db.habit.update({ where: { id }, data });
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      await requireOwnHabit(input.id, ctx.session.userId);
      return db.habit.delete({ where: { id: input.id } });
    }),

  toggleCheckin: protectedProcedure
    .input(z.object({ habitId: z.string(), date: dateKeySchema, today: dateKeySchema }))
    .mutation(async ({ input, ctx }) => {
      await requireOwnHabit(input.habitId, ctx.session.userId);
      if (input.date > input.today) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Can't check in for a future date" });
      }

      const date = dateKeyToDate(input.date);
      const existing = await db.habitCheckin.findUnique({
        where: { habitId_date: { habitId: input.habitId, date } },
      });

      if (existing) {
        await db.habitCheckin.delete({ where: { id: existing.id } });
        return { checked: false };
      }
      await db.habitCheckin.create({ data: { habitId: input.habitId, date } });
      return { checked: true };
    }),
});

export type HabitsRouter = typeof habitsRouter;
