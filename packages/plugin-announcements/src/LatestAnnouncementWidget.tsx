"use client";

import type { ReactNode } from "react";
import { Megaphone } from "lucide-react";

import { trpc } from "./client";
import { AnnouncementsProvider } from "./AnnouncementsProvider";

function WidgetShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4">
      <h2 className="text-sm font-medium">Latest announcement</h2>
      {children}
    </div>
  );
}

function LatestAnnouncementWidgetInner() {
  const query = trpc.list.useQuery();

  if (query.isLoading) {
    return (
      <WidgetShell>
        <p className="text-muted-foreground text-sm">Loading…</p>
      </WidgetShell>
    );
  }
  if (query.error) {
    return (
      <WidgetShell>
        <p className="text-destructive text-sm">{query.error.message}</p>
      </WidgetShell>
    );
  }

  const latest = query.data?.[0];

  if (!latest) {
    return (
      <WidgetShell>
        <p className="text-muted-foreground text-xs">No announcements yet.</p>
      </WidgetShell>
    );
  }

  return (
    <WidgetShell>
      <div className="flex items-start gap-2">
        <Megaphone className="text-muted-foreground mt-0.5 size-4 shrink-0" />
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">{latest.title}</p>
          <p className="text-muted-foreground line-clamp-2 text-xs">{latest.body}</p>
          <p className="text-muted-foreground text-xs">
            {new Date(latest.publishedAt).toLocaleDateString()}
          </p>
        </div>
      </div>
    </WidgetShell>
  );
}

export function LatestAnnouncementWidget() {
  return (
    <AnnouncementsProvider>
      <LatestAnnouncementWidgetInner />
    </AnnouncementsProvider>
  );
}
