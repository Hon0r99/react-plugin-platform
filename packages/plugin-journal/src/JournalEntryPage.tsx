"use client";

import Link from "next/link";
import { useState } from "react";
import type { RouteParams } from "@repo/plugin-contract";

import { Button } from "@repo/ui/components/button";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";

import { trpc } from "./client";
import { JournalProvider } from "./JournalProvider";
import { shiftDateKey, todayKey } from "./date";

export function JournalEntryPage({ params }: { params: RouteParams }) {
  // params.date is always present for a "/journal/:date" match — the
  // fallback only guards the type (noUncheckedIndexedAccess), not a real
  // runtime case.
  const date = params.date ?? todayKey();
  return (
    <JournalProvider>
      <JournalEntryPageInner date={date} />
    </JournalProvider>
  );
}

function JournalEntryPageInner({ date }: { date: string }) {
  const entryQuery = trpc.byDate.useQuery({ date });
  const utils = trpc.useUtils();
  const [body, setBody] = useState("");

  // Load the saved entry into the textarea whenever it changes (first load,
  // date change, after save/delete). Done during render rather than in an
  // effect — see
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  const savedBody = entryQuery.data?.body ?? "";
  const [syncedBody, setSyncedBody] = useState<string | null>(null);
  if (syncedBody !== savedBody) {
    setSyncedBody(savedBody);
    setBody(savedBody);
  }

  const save = trpc.save.useMutation({
    onSuccess: () => {
      void utils.byDate.invalidate({ date });
      void utils.list.invalidate();
    },
  });
  const remove = trpc.delete.useMutation({
    onSuccess: () => {
      setBody("");
      void utils.byDate.invalidate({ date });
      void utils.list.invalidate();
    },
  });

  return (
    <div className="flex max-w-lg flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">{date}</h1>
          {date === todayKey() && (
            <p className="text-muted-foreground text-sm">Today</p>
          )}
        </div>
        <div className="flex gap-1.5">
          <Button asChild variant="outline" size="sm">
            <Link href={`/journal/${shiftDateKey(date, -1)}`}>&larr; Prev</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/journal/${shiftDateKey(date, 1)}`}>Next &rarr;</Link>
          </Button>
        </div>
      </div>

      {entryQuery.isLoading ? (
        <p className="text-muted-foreground text-sm">Loading…</p>
      ) : entryQuery.error ? (
        <p className="text-destructive text-sm">{entryQuery.error.message}</p>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={e => {
            e.preventDefault();
            save.mutate({ date, body });
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="journal-body">Entry</Label>
            <Textarea
              id="journal-body"
              rows={10}
              value={body}
              onChange={e => setBody(e.target.value)}
              placeholder="Write about your day…"
              required
            />
          </div>
          {save.error && <p className="text-destructive text-sm">{save.error.message}</p>}
          {save.isSuccess && <p className="text-muted-foreground text-sm">Saved.</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
            {entryQuery.data && (
              <Button
                type="button"
                variant="outline"
                disabled={remove.isPending}
                onClick={() => remove.mutate({ date })}
              >
                {remove.isPending ? "Deleting…" : "Delete"}
              </Button>
            )}
          </div>
        </form>
      )}

      <Link href="/journal" className="text-muted-foreground text-sm hover:underline">
        &larr; Back to all entries
      </Link>
    </div>
  );
}
