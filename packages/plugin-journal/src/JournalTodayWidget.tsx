"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { trpc } from "./client";
import { JournalProvider } from "./JournalProvider";
import { todayKey } from "./date";

function WidgetShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4">
      <h2 className="text-sm font-medium">Journal</h2>
      {children}
    </div>
  );
}

function JournalTodayWidgetInner() {
  const date = todayKey();
  const entryQuery = trpc.byDate.useQuery({ date });

  if (entryQuery.isLoading) {
    return (
      <WidgetShell>
        <p className="text-muted-foreground text-sm">Loading…</p>
      </WidgetShell>
    );
  }
  if (entryQuery.error) {
    return (
      <WidgetShell>
        <p className="text-destructive text-sm">{entryQuery.error.message}</p>
      </WidgetShell>
    );
  }

  return (
    <WidgetShell>
      {entryQuery.data ? (
        <p className="text-muted-foreground line-clamp-3 text-sm">{entryQuery.data.body}</p>
      ) : (
        <p className="text-muted-foreground text-sm">No entry for today yet.</p>
      )}
      <Link href={`/journal/${date}`} className="text-sm hover:underline">
        {entryQuery.data ? "Edit today's entry" : "Write today's entry"} &rarr;
      </Link>
    </WidgetShell>
  );
}

export function JournalTodayWidget() {
  return (
    <JournalProvider>
      <JournalTodayWidgetInner />
    </JournalProvider>
  );
}
