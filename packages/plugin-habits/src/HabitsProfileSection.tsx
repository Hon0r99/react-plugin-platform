"use client";

import Link from "next/link";
import { Flame } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";

import { trpc } from "./client";
import { HabitsProvider } from "./HabitsProvider";
import { todayLocalKey } from "./localDate";

/** Habits' card in Profile's `profile.sections` slot (ADR-005). */
export function HabitsProfileSection() {
  return (
    <HabitsProvider>
      <Card>
        <CardHeader>
          <CardTitle>Habits</CardTitle>
          <CardDescription>Your current streaks.</CardDescription>
        </CardHeader>
        <CardContent>
          <Streaks />
        </CardContent>
      </Card>
    </HabitsProvider>
  );
}

function Streaks() {
  const habitsQuery = trpc.list.useQuery({ today: todayLocalKey() });

  if (habitsQuery.isLoading) return <p className="text-muted-foreground text-sm">Loading…</p>;
  if (habitsQuery.error) return <p className="text-destructive text-sm">{habitsQuery.error.message}</p>;

  const habits = habitsQuery.data ?? [];
  if (habits.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No habits yet. <Link href="/habits" className="underline">Add one</Link>.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {habits.map(h => (
        <li key={h.id} className="flex items-center justify-between gap-2">
          <span>{h.name}</span>
          <span className="text-muted-foreground flex items-center gap-1 text-xs">
            <Flame className="size-3.5" /> {h.currentStreak} / best {h.bestStreak}
          </span>
        </li>
      ))}
    </ul>
  );
}
