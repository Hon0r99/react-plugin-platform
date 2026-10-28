"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import superjson from "superjson";

import { trpc } from "./client";
import { pluginTrpcUrl } from "@repo/plugin-contract";
import { PLUGIN_ID } from "./id";

/**
 * Shared by AnnouncementsPage and LatestAnnouncementWidget — each mounts its
 * own instance (own QueryClient, own tRPC client). See docs/PLUGINS.md.
 */
export function AnnouncementsProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  const [trpcClient] = useState(() =>
    trpc.createClient({
      links: [httpBatchLink({ url: pluginTrpcUrl(PLUGIN_ID), transformer: superjson })],
    })
  );

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </trpc.Provider>
  );
}
