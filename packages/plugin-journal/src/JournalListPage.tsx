"use client";

import Link from "next/link";

import { Button } from "@repo/ui/components/button";

import { trpc, type RouterOutputs } from "./client";
import { JournalProvider } from "./JournalProvider";
import { todayKey } from "./date";

export function JournalListPage() {
  return (
    <JournalProvider>
      <div className="flex flex-col gap-6 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold">Journal</h1>
            <p className="text-muted-foreground text-sm">
              One entry per day — private to you.
            </p>
          </div>
          <Button asChild size="sm">
            <Link href={`/journal/${todayKey()}`}>Today&apos;s entry</Link>
          </Button>
        </div>
        <EntryList />
      </div>
    </JournalProvider>
  );
}

type Entry = RouterOutputs["list"][number];

function EntryList() {
  const entriesQuery = trpc.list.useQuery();

  if (entriesQuery.isLoading) {
    return <p className="text-muted-foreground text-sm">Loading…</p>;
  }
  if (entriesQuery.error) {
    return <p className="text-destructive text-sm">{entriesQuery.error.message}</p>;
  }

  const entries = entriesQuery.data ?? [];
  if (entries.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No entries yet — write today&apos;s to get started.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {entries.map(entry => (
        <EntryRow key={entry.id} entry={entry} />
      ))}
    </ul>
  );
}

function EntryRow({ entry }: { entry: Entry }) {
  return (
    <li>
      <Link
        href={`/journal/${entry.date}`}
        className="hover:bg-muted flex flex-col gap-1 rounded-lg border p-3"
      >
        <span className="text-sm font-medium">{entry.date}</span>
        <span className="text-muted-foreground line-clamp-2 text-xs">{entry.body}</span>
      </Link>
    </li>
  );
}
