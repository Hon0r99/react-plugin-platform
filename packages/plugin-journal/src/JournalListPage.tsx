"use client";

import Link from "next/link";
import { useState } from "react";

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

type Entry = RouterOutputs["list"]["items"][number];

function EntryList() {
  const [page, setPage] = useState(1);
  const entriesQuery = trpc.list.useQuery({ page });

  if (entriesQuery.isLoading) {
    return <p className="text-muted-foreground text-sm">Loading…</p>;
  }
  if (entriesQuery.error) {
    return <p className="text-destructive text-sm">{entriesQuery.error.message}</p>;
  }

  const entries = entriesQuery.data?.items ?? [];
  const totalCount = entriesQuery.data?.totalCount ?? 0;
  const pageSize = entriesQuery.data?.pageSize ?? 1;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  if (totalCount === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No entries yet — write today&apos;s to get started.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {entries.map(entry => (
          <EntryRow key={entry.id} entry={entry} />
        ))}
      </ul>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-muted-foreground text-xs">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(p => p - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage(p => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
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
