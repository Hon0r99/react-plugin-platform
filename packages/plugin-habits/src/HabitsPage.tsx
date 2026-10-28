"use client";

import { useState } from "react";
import { Flame, Pencil, Plus, Tag, Trash2, Trophy } from "lucide-react";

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
import { HabitsProvider } from "./HabitsProvider";
import { HeatmapGrid } from "./HeatmapGrid";
import { todayLocalKey } from "./localDate";

type Habit = RouterOutputs["list"][number];

export function HabitsPage() {
  return (
    <HabitsProvider>
      <div className="flex flex-col gap-6 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold">Habits</h1>
            <p className="text-muted-foreground text-sm">
              Track daily habits — private to you.
            </p>
          </div>
          <HabitFormDialog />
        </div>
        <HabitList />
      </div>
    </HabitsProvider>
  );
}

function HabitList() {
  // Computed once per render, from the browser's own clock — the server
  // never guesses what day it is (ROADMAP.md P16).
  const today = todayLocalKey();
  const habitsQuery = trpc.list.useQuery({ today });

  if (habitsQuery.isLoading) {
    return <p className="text-muted-foreground text-sm">Loading…</p>;
  }
  if (habitsQuery.error) {
    return <p className="text-destructive text-sm">{habitsQuery.error.message}</p>;
  }

  const habits = habitsQuery.data ?? [];
  if (habits.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No habits yet — add one to start tracking.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {habits.map(habit => (
        <HabitCard key={habit.id} habit={habit} today={today} />
      ))}
    </div>
  );
}

function HabitCard({ habit, today }: { habit: Habit; today: string }) {
  const utils = trpc.useUtils();
  const toggle = trpc.toggleCheckin.useMutation({
    onSuccess: () => utils.list.invalidate(),
  });

  const checkinDates = new Set(habit.checkinDates);

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium">{habit.name}</p>
          {habit.description && (
            <p className="text-muted-foreground text-xs">{habit.description}</p>
          )}
        </div>
        <div className="flex gap-1">
          <HabitFormDialog habit={habit} />
          <DeleteHabitButton habit={habit} />
        </div>
      </div>

      <div className="text-muted-foreground flex gap-4 text-xs">
        <span className="flex items-center gap-1">
          <Flame className="size-3.5" /> {habit.currentStreak} day streak
        </span>
        <span className="flex items-center gap-1">
          <Trophy className="size-3.5" /> {habit.bestStreak} best
        </span>
        {habit.taskTag && (
          <span className="flex items-center gap-1" title="Completing a task with this tag checks the habit in">
            <Tag className="size-3.5" /> #{habit.taskTag}
          </span>
        )}
      </div>

      <HeatmapGrid
        checkinDates={checkinDates}
        today={today}
        disabled={toggle.isPending}
        onToggle={date => toggle.mutate({ habitId: habit.id, date, today })}
      />
      {toggle.error && <p className="text-destructive text-xs">{toggle.error.message}</p>}
    </div>
  );
}

function HabitFormDialog({ habit }: { habit?: Habit }) {
  const isEdit = Boolean(habit);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(habit?.name ?? "");
  const [description, setDescription] = useState(habit?.description ?? "");
  const [taskTag, setTaskTag] = useState(habit?.taskTag ?? "");
  const utils = trpc.useUtils();

  const create = trpc.create.useMutation({
    onSuccess: () => {
      void utils.list.invalidate();
      setOpen(false);
      setName("");
      setDescription("");
      setTaskTag("");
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
            <Plus /> New habit
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit habit" : "New habit"}</DialogTitle>
          <DialogDescription>Only you can see this habit.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={e => {
            e.preventDefault();
            if (isEdit) {
              update.mutate({ id: habit!.id, name, description: description || undefined, taskTag });
            } else {
              create.mutate({ name, description: description || undefined, taskTag });
            }
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="habit-name">Name</Label>
            <Input id="habit-name" value={name} onChange={e => setName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="habit-description">Description</Label>
            <Textarea
              id="habit-description"
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="habit-task-tag">Task tag</Label>
            <Input
              id="habit-task-tag"
              value={taskTag}
              placeholder="e.g. running"
              onChange={e => setTaskTag(e.target.value)}
            />
            <p className="text-muted-foreground text-xs">
              Optional. Completing a task with #{taskTag.replace(/^#/, "") || "tag"} in its title checks
              this habit in for that day.
            </p>
          </div>
          {mutation.error && <p className="text-destructive text-sm">{mutation.error.message}</p>}
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : isEdit ? "Save changes" : "Create habit"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteHabitButton({ habit }: { habit: Habit }) {
  const utils = trpc.useUtils();
  const deleteHabit = trpc.delete.useMutation({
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
          <AlertDialogTitle>Delete “{habit.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes all its checkins too. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {deleteHabit.error && (
          <p className="text-destructive text-sm">{deleteHabit.error.message}</p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => deleteHabit.mutate({ id: habit.id })}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
