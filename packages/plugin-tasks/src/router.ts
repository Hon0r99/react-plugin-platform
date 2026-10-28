import { router, protectedProcedure } from "@repo/trpc";
import { db } from "@repo/db";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { extractTags, taskCompleted } from "./events";

const statusSchema = z.enum(["TODO", "IN_PROGRESS", "DONE"]);
const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");

async function requireOwnTask(id: string, userId: string) {
  const task = await db.task.findUnique({ where: { id } });
  // NOT_FOUND (not FORBIDDEN) for a task that exists but belongs to someone
  // else — this never reveals that the id belongs to another user.
  if (!task || task.ownerId !== userId) throw new TRPCError({ code: "NOT_FOUND" });
  return task;
}

export const tasksRouter = router({
  // The board has no pagination UI (a paginated kanban column is an
  // awkward UX, see ROADMAP.md P17) — just a generous cap so one user's
  // history can't make this query unbounded. Ordered soonest-due first, so
  // a user who somehow has more than this many open tasks still sees the
  // most urgent ones.
  list: protectedProcedure.query(async ({ ctx }) => {
    return db.task.findMany({
      where: { ownerId: ctx.session.userId },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      take: 200,
    });
  }),

  create: protectedProcedure
    .input(
      z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        dueDate: z.date().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      return db.task.create({
        data: { ...input, ownerId: ctx.session.userId },
      });
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        title: z.string().min(1),
        description: z.string().optional(),
        dueDate: z.date().optional().nullable(),
      })
    )
    .mutation(async ({ input: { id, ...data }, ctx }) => {
      await requireOwnTask(id, ctx.session.userId);
      return db.task.update({ where: { id }, data });
    }),

  // `today` is the caller's local date (same rule as plugin-habits, ROADMAP
  // P16): it becomes `completedOn` in the `tasks.task.completed` event.
  setStatus: protectedProcedure
    .input(z.object({ id: z.string(), status: statusSchema, today: dateKeySchema }))
    .mutation(async ({ input, ctx }) => {
      const before = await requireOwnTask(input.id, ctx.session.userId);
      const task = await db.task.update({ where: { id: input.id }, data: { status: input.status } });
      // Only a real transition: re-saving a DONE task isn't a new completion.
      if (task.status === "DONE" && before.status !== "DONE") {
        await ctx.events?.emit(taskCompleted, {
          taskId: task.id,
          title: task.title,
          tags: extractTags(task.title),
          completedOn: input.today,
        });
      }
      return task;
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      await requireOwnTask(input.id, ctx.session.userId);
      return db.task.delete({ where: { id: input.id } });
    }),
});

export type TasksRouter = typeof tasksRouter;
