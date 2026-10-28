"use client";

import { useEffect, useRef, useState } from "react";
import { Coffee, Flame, Play, Square } from "lucide-react";

import { Button } from "@repo/ui/components/button";

import { trpc, type RouterOutputs } from "./client";
import { PomodoroProvider } from "./PomodoroProvider";
import { startOfLocalDay } from "./localDay";

type Active = NonNullable<RouterOutputs["status"]["active"]>;

export function PomodoroPage() {
  return (
    <PomodoroProvider>
      <div className="flex flex-col gap-6 p-6">
        <div>
          <h1 className="text-xl font-semibold">Pomodoro</h1>
          <Subtitle />
        </div>
        <Timer />
      </div>
    </PomodoroProvider>
  );
}

function Subtitle() {
  // Same query (and cache entry) as Timer's, so this costs no extra request.
  const { data } = trpc.status.useQuery({ dayStart: startOfLocalDay() });
  const work = data?.settings.workMinutes ?? 25;
  const rest = data?.settings.breakMinutes ?? 5;
  return (
    <p className="text-muted-foreground text-sm">
      {work} minutes of focus, {rest} minutes of break — private to you. Change the lengths
      in Settings.
    </p>
  );
}

function Timer() {
  const utils = trpc.useUtils();
  // Computed fresh each render, from the browser's own clock — stable
  // across re-renders within the same local day, so it won't cause the
  // query to keep refetching. See ROADMAP.md P16.
  const statusQuery = trpc.status.useQuery(
    { dayStart: startOfLocalDay() },
    { refetchInterval: 5000 }
  );

  const start = trpc.start.useMutation({ onSuccess: () => utils.status.invalidate() });
  const complete = trpc.complete.useMutation({ onSuccess: () => utils.status.invalidate() });
  const stop = trpc.stop.useMutation({ onSuccess: () => utils.status.invalidate() });

  const active = statusQuery.data?.active ?? null;
  const [remainingMs, setRemainingMs] = useState(0);
  const completingRef = useRef<string | null>(null);

  useEffect(() => {
    if (!active) {
      setRemainingMs(0);
      return;
    }

    const plannedEnd = new Date(active.startedAt).getTime() + active.durationSec * 1000;

    const tick = () => {
      const remaining = plannedEnd - Date.now();
      if (remaining <= 0) {
        setRemainingMs(0);
        if (completingRef.current !== active.id) {
          completingRef.current = active.id;
          complete.mutate({ id: active.id });
        }
        return;
      }
      setRemainingMs(remaining);
    };

    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
    // Only the active session's identity matters — startedAt/durationSec
    // don't change for the same session, and re-reading them from the
    // closure above is intentional.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id]);

  if (statusQuery.isLoading) {
    return <p className="text-muted-foreground text-sm">Loading…</p>;
  }
  if (statusQuery.error) {
    return <p className="text-destructive text-sm">{statusQuery.error.message}</p>;
  }

  const completedToday = statusQuery.data?.completedToday ?? 0;

  return (
    <div className="flex max-w-sm flex-col items-center gap-6 rounded-lg border p-8">
      <div className="text-muted-foreground flex items-center gap-1 text-sm">
        <Flame className="size-3.5" /> {completedToday} completed today
      </div>

      <PhaseBadge active={active} />

      <div className="font-mono text-6xl tabular-nums">{formatTime(remainingMs)}</div>

      {active && <Progress active={active} remainingMs={remainingMs} />}

      {!active && (
        <Button onClick={() => start.mutate()} disabled={start.isPending}>
          <Play /> Start Pomodoro
        </Button>
      )}
      {active && (
        <Button variant="outline" onClick={() => stop.mutate({ id: active.id })} disabled={stop.isPending}>
          <Square /> {active.phase === "WORK" ? "Stop" : "Skip break"}
        </Button>
      )}

      {(start.error || stop.error) && (
        <p className="text-destructive text-sm">{(start.error ?? stop.error)?.message}</p>
      )}
    </div>
  );
}

function PhaseBadge({ active }: { active: Active | null }) {
  if (!active) {
    return <p className="text-muted-foreground text-sm">Ready when you are.</p>;
  }
  return active.phase === "WORK" ? (
    <p className="flex items-center gap-1 text-sm font-medium">
      <Flame className="size-4" /> Focus time
    </p>
  ) : (
    <p className="text-muted-foreground flex items-center gap-1 text-sm font-medium">
      <Coffee className="size-4" /> Break time
    </p>
  );
}

function Progress({ active, remainingMs }: { active: Active; remainingMs: number }) {
  const totalMs = active.durationSec * 1000;
  const pct = Math.min(100, Math.max(0, 100 - (remainingMs / totalMs) * 100));
  return (
    <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
      <div
        className="bg-primary h-full rounded-full transition-[width]"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function formatTime(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
