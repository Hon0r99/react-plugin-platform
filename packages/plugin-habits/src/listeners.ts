import { z } from "zod";
import { db } from "@repo/db";
import { defineEvent, defineListener } from "@repo/trpc";
import { dateKeyToDate } from "./streaks";

/**
 * What this plugin reacts to (ROADMAP E5, ADR-005). Server-only: the host
 * registers `habitsListeners` with its event bus (apps/web/src/server/events.ts).
 */

/**
 * Our own copy of plugin-tasks' `tasks.task.completed@1` -- only the fields
 * we use. Habits doesn't import plugin-tasks: while Tasks is switched off
 * the listener just never fires, and if Tasks changes the payload the bus
 * skips this listener instead of feeding it something it doesn't
 * understand. `dependsOn` in the manifest pins the major version.
 */
const taskCompleted = defineEvent(
  "tasks.task.completed",
  1,
  z.object({
    tags: z.array(z.string()),
    completedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
);

/** Completing a task tagged `#<taskTag>` checks those habits in for that day. */
const checkInTaggedHabits = defineListener(taskCompleted, "checkInTaggedHabits", async (event, { session }) => {
  if (!session || event.tags.length === 0) return;
  const habits = await db.habit.findMany({
    where: { ownerId: session.userId, taskTag: { in: event.tags } },
    select: { id: true },
  });
  if (habits.length === 0) return;
  // Already checked in that day is fine: unique (habitId, date) + skipDuplicates.
  const date = dateKeyToDate(event.completedOn);
  await db.habitCheckin.createMany({
    data: habits.map(h => ({ habitId: h.id, date })),
    skipDuplicates: true,
  });
});

export const habitsListeners = [checkInTaggedHabits];
