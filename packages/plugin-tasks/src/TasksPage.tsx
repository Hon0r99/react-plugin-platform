"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import { ArrowLeft, ArrowRight, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/components/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@repo/ui/components/alert-dialog";

import { trpc, type RouterOutputs } from "./client";

type Task = RouterOutputs["list"][number];
type Status = Task["status"];

const COLUMNS: { status: Status; label: string }[] = [
  { status: "TODO", label: "To do" },
  { status: "IN_PROGRESS", label: "In progress" },
  { status: "DONE", label: "Done" },
];

export function TasksPage() {
  const [queryClient] = useState(() => new QueryClient());
  const [trpcClient] = useState(() =>
    trpc.createClient({
      links: [httpBatchLink({ url: "/api/trpc/tasks", transformer: superjson })],
    })
  );

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <div className="flex flex-col gap-6 p-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-semibold">Tasks</h1>
              <p className="text-muted-foreground text-sm">
                Your own task list — private to you.
              </p>
            </div>
            <TaskFormDialog />
          </div>
          <TaskBoard />
        </div>
      </QueryClientProvider>
    </trpc.Provider>
  );
}

function TaskBoard() {
  const tasksQuery = trpc.list.useQuery();

  if (tasksQuery.isLoading) {
    return <p className="text-muted-foreground text-sm">Loading…</p>;
  }
  if (tasksQuery.error) {
    return <p className="text-destructive text-sm">{tasksQuery.error.message}</p>;
  }

  const tasks = tasksQuery.data ?? [];

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {COLUMNS.map(column => (
        <div key={column.status} className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-medium">{column.label}</h2>
            <span className="text-muted-foreground text-xs">
              {tasks.filter(t => t.status === column.status).length}
            </span>
          </div>
          <div className="flex flex-col gap-2">
            {tasks
              .filter(t => t.status === column.status)
              .map(task => (
                <TaskCard key={task.id} task={task} />
              ))}
            {tasks.filter(t => t.status === column.status).length === 0 && (
              <p className="text-muted-foreground text-xs">Nothing here.</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function TaskCard({ task }: { task: Task }) {
  const utils = trpc.useUtils();
  const setStatus = trpc.setStatus.useMutation({
    onSuccess: () => utils.list.invalidate(),
  });

  const dueDate = task.dueDate ? new Date(task.dueDate) : null;
  const overdue = dueDate !== null && task.status !== "DONE" && dueDate < new Date();

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium">{task.title}</p>
        <div className="flex gap-1">
          <TaskFormDialog task={task} />
          <DeleteTaskButton task={task} />
        </div>
      </div>
      {task.description && (
        <p className="text-muted-foreground line-clamp-3 text-xs">{task.description}</p>
      )}
      {dueDate && (
        <Badge variant={overdue ? "destructive" : "outline"} className="w-fit">
          {overdue ? "Overdue: " : "Due "}
          {dueDate.toLocaleDateString()}
        </Badge>
      )}
      <div className="flex gap-1.5">
        {task.status === "TODO" && (
          <Button
            size="sm"
            variant="outline"
            disabled={setStatus.isPending}
            onClick={() => setStatus.mutate({ id: task.id, status: "IN_PROGRESS" })}
          >
            Start <ArrowRight />
          </Button>
        )}
        {task.status === "IN_PROGRESS" && (
          <>
            <Button
              size="sm"
              variant="outline"
              disabled={setStatus.isPending}
              onClick={() => setStatus.mutate({ id: task.id, status: "TODO" })}
            >
              <ArrowLeft /> Back
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={setStatus.isPending}
              onClick={() => setStatus.mutate({ id: task.id, status: "DONE" })}
            >
              Done <ArrowRight />
            </Button>
          </>
        )}
        {task.status === "DONE" && (
          <Button
            size="sm"
            variant="outline"
            disabled={setStatus.isPending}
            onClick={() => setStatus.mutate({ id: task.id, status: "TODO" })}
          >
            <RotateCcw /> Reopen
          </Button>
        )}
      </div>
      {setStatus.error && <p className="text-destructive text-xs">{setStatus.error.message}</p>}
    </div>
  );
}

function TaskFormDialog({ task }: { task?: Task }) {
  const isEdit = Boolean(task);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [dueDate, setDueDate] = useState(toDateInputValue(task?.dueDate));
  const utils = trpc.useUtils();

  const create = trpc.create.useMutation({
    onSuccess: () => {
      void utils.list.invalidate();
      setOpen(false);
      setTitle("");
      setDescription("");
      setDueDate("");
    },
  });
  const update = trpc.update.useMutation({
    onSuccess: () => {
      void utils.list.invalidate();
      setOpen(false);
    },
  });

  const mutation = isEdit ? update : create;

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (!next) mutation.reset();
      }}
    >
      <DialogTrigger asChild>
        {isEdit ? (
          <Button variant="outline" size="icon-sm">
            <Pencil />
          </Button>
        ) : (
          <Button size="sm">
            <Plus /> New task
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit task" : "New task"}</DialogTitle>
          <DialogDescription>Only you can see this task.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={e => {
            e.preventDefault();
            const parsedDueDate = dueDate ? new Date(dueDate) : undefined;
            if (isEdit) {
              update.mutate({ id: task!.id, title, description: description || undefined, dueDate: parsedDueDate ?? null });
            } else {
              create.mutate({ title, description: description || undefined, dueDate: parsedDueDate });
            }
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="task-title">Title</Label>
            <Input id="task-title" value={title} onChange={e => setTitle(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="task-description">Description</Label>
            <Textarea
              id="task-description"
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="task-due-date">Due date</Label>
            <Input
              id="task-due-date"
              type="date"
              value={dueDate}
              onChange={e => setDueDate(e.target.value)}
            />
          </div>
          {mutation.error && <p className="text-destructive text-sm">{mutation.error.message}</p>}
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : isEdit ? "Save changes" : "Create task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteTaskButton({ task }: { task: Task }) {
  const utils = trpc.useUtils();
  const deleteTask = trpc.delete.useMutation({
    onSuccess: () => utils.list.invalidate(),
  });

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="icon-sm">
          <Trash2 />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{task.title}”?</AlertDialogTitle>
          <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        {deleteTask.error && <p className="text-destructive text-sm">{deleteTask.error.message}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => deleteTask.mutate({ id: task.id })}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function toDateInputValue(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = new Date(date);
  return d.toISOString().slice(0, 10);
}
