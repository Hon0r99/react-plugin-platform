import { router, protectedProcedure } from "@repo/trpc";
import { db } from "@repo/db";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getPluginSettings } from "@repo/core-plugins";
import { PLUGIN_ID } from "./id";
import { pomodoroSettings, type PomodoroSettings } from "./settings";

const DAY_MS = 24 * 60 * 60 * 1000;

// Session lengths come from the user's settings (ROADMAP E4), read when a
// session starts. A running session keeps the length it started with:
// `durationSec` is stored on the row, so changing settings mid-session
// never moves its end.
function settingsFor(userId: string) {
  return getPluginSettings(PLUGIN_ID, pomodoroSettings, userId);
}

function durationSec(phase: "WORK" | "BREAK", settings: PomodoroSettings): number {
  return (phase === "WORK" ? settings.workMinutes : settings.breakMinutes) * 60;
}

async function requireOwnSession(id: string, userId: string) {
  const session = await db.pomodoroSession.findUnique({ where: { id } });
  // NOT_FOUND (not FORBIDDEN) for a session that exists but belongs to
  // someone else — never reveals that the id belongs to another user.
  if (!session || session.ownerId !== userId) throw new TRPCError({ code: "NOT_FOUND" });
  return session;
}

export const pomodoroRouter = router({
  // `dayStart` is the start of the caller's own local calendar day,
  // computed client-side (see plugin-pomodoro/src/localDay.ts) — the
  // router never computes "today" itself (ROADMAP.md P16), so "completed
  // today" always matches the day the user is actually looking at,
  // regardless of what timezone the server process runs in.
  status: protectedProcedure
    .input(z.object({ dayStart: z.date() }))
    .query(async ({ ctx, input }) => {
      const dayEnd = new Date(input.dayStart.getTime() + DAY_MS);
      const [active, completedToday, settings] = await Promise.all([
        db.pomodoroSession.findFirst({
          where: { ownerId: ctx.session.userId, completedAt: null },
        }),
        db.pomodoroSession.count({
          where: {
            ownerId: ctx.session.userId,
            phase: "WORK",
            completed: true,
            completedAt: { gte: input.dayStart, lt: dayEnd },
          },
        }),
        settingsFor(ctx.session.userId),
      ]);
      return { active, completedToday, settings };
    }),

  // Always starts a WORK session — a Pomodoro always begins with focus
  // time; breaks only ever happen via the auto-transition in `complete`.
  start: protectedProcedure.mutation(async ({ ctx }) => {
    const active = await db.pomodoroSession.findFirst({
      where: { ownerId: ctx.session.userId, completedAt: null },
    });
    if (active) {
      throw new TRPCError({ code: "CONFLICT", message: "A session is already running" });
    }

    const settings = await settingsFor(ctx.session.userId);
    return db.pomodoroSession.create({
      data: {
        ownerId: ctx.session.userId,
        phase: "WORK",
        startedAt: new Date(),
        durationSec: durationSec("WORK", settings),
      },
    });
  }),

  // Called by the client once its local countdown reaches zero. Verifies
  // the planned end has actually passed (can't complete early — that's
  // what `stop` is for) and starts the next phase automatically.
  complete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const session = await requireOwnSession(input.id, ctx.session.userId);
      if (session.completedAt) {
        throw new TRPCError({ code: "CONFLICT", message: "Session already ended" });
      }
      const plannedEnd = session.startedAt.getTime() + session.durationSec * 1000;
      if (Date.now() < plannedEnd) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Session hasn't finished yet" });
      }

      await db.pomodoroSession.update({
        where: { id: input.id },
        data: { completedAt: new Date(), completed: true },
      });

      const nextPhase = session.phase === "WORK" ? "BREAK" : "WORK";
      const settings = await settingsFor(ctx.session.userId);
      return db.pomodoroSession.create({
        data: {
          ownerId: ctx.session.userId,
          phase: nextPhase,
          startedAt: new Date(),
          durationSec: durationSec(nextPhase, settings),
        },
      });
    }),

  // Stops the active session early (skip). Does not count toward
  // "completed today" and does not auto-start the next phase — the user
  // has to hit "Start" again.
  stop: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const session = await requireOwnSession(input.id, ctx.session.userId);
      if (session.completedAt) {
        throw new TRPCError({ code: "CONFLICT", message: "Session already ended" });
      }
      return db.pomodoroSession.update({
        where: { id: input.id },
        data: { completedAt: new Date(), completed: false },
      });
    }),
});

export type PomodoroRouter = typeof pomodoroRouter;
