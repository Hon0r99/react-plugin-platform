"use client";

import type { ReactNode } from "react";
import { CheckCircle2, Circle, CircleDot } from "lucide-react";

import { trpc } from "./client";
import { TasksProvider } from "./TasksProvider";

function WidgetShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4">
      <h2 className="text-sm font-medium">Tasks</h2>
      {children}
    </div>
  );
}

function TaskSummaryWidgetInner() {
  const tasksQuery = trpc.list.useQuery();

  if (tasksQuery.isLoading) {
    return (
      <WidgetShell>
        <p className="text-muted-foreground text-sm">Loading…</p>
      </WidgetShell>
    );
  }
  if (tasksQuery.error) {
    return (
      <WidgetShell>
        <p className="text-destructive text-sm">{tasksQuery.error.message}</p>
      </WidgetShell>
    );
  }

  const tasks = tasksQuery.data ?? [];
  const counts = {
    TODO: tasks.filter(t => t.status === "TODO").length,
    IN_PROGRESS: tasks.filter(t => t.status === "IN_PROGRESS").length,
    DONE: tasks.filter(t => t.status === "DONE").length,
  };

  const now = new Date();
  const upcoming = tasks
    .filter(t => t.status !== "DONE" && t.dueDate)
    .sort((a, b) => new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime())
    .slice(0, 5);

  return (
    <WidgetShell>
      <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span className="flex items-center gap-1 whitespace-nowrap">
          <Circle className="size-3.5" /> {counts.TODO} to do
        </span>
        <span className="flex items-center gap-1 whitespace-nowrap">
          <CircleDot className="size-3.5" /> {counts.IN_PROGRESS} in progress
        </span>
        <span className="flex items-center gap-1 whitespace-nowrap">
          <CheckCircle2 className="size-3.5" /> {counts.DONE} done
        </span>
      </div>

      {upcoming.length > 0 && (
        <ul className="flex flex-col gap-1">
          {upcoming.map(task => {
            const due = new Date(task.dueDate!);
            const overdue = due < now;
            return (
              <li key={task.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{task.title}</span>
                <span
                  className={overdue ? "text-destructive text-xs" : "text-muted-foreground text-xs"}
                >
                  {due.toLocaleDateString()}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {upcoming.length === 0 && tasks.length > 0 && (
        <p className="text-muted-foreground text-xs">No upcoming due dates.</p>
      )}
      {tasks.length === 0 && (
        <p className="text-muted-foreground text-xs">No tasks yet — visit Tasks to add one.</p>
      )}
    </WidgetShell>
  );
}

export function TaskSummaryWidget() {
  return (
    <TasksProvider>
      <TaskSummaryWidgetInner />
    </TasksProvider>
  );
}
