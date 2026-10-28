"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import superjson from "superjson";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/tabs";

import { trpc } from "./client";
import { UsersTab } from "./components/UsersTab";
import { RolesTab } from "./components/RolesTab";
import { PermissionsTab } from "./components/PermissionsTab";
import { PluginsTab } from "./components/PluginsTab";
import { pluginTrpcUrl } from "@repo/plugin-contract";
import { PLUGIN_ID } from "./id";

export function AdminPage() {
  const [queryClient] = useState(() => new QueryClient());
  const [trpcClient] = useState(() =>
    trpc.createClient({
      links: [
        httpBatchLink({
          url: pluginTrpcUrl(PLUGIN_ID),
          transformer: superjson,
        }),
      ],
    })
  );

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <div className="flex flex-col gap-6 p-6">
          <div>
            <h1 className="text-xl font-semibold">Admin</h1>
            <p className="text-muted-foreground text-sm">
              Manage users, roles, permissions and plugins.
            </p>
          </div>

          <Tabs defaultValue="users">
            <TabsList>
              <TabsTrigger value="users">Users</TabsTrigger>
              <TabsTrigger value="roles">Roles</TabsTrigger>
              <TabsTrigger value="permissions">Permissions</TabsTrigger>
              <TabsTrigger value="plugins">Plugins</TabsTrigger>
            </TabsList>
            <TabsContent value="users">
              <UsersTab />
            </TabsContent>
            <TabsContent value="roles">
              <RolesTab />
            </TabsContent>
            <TabsContent value="permissions">
              <PermissionsTab />
            </TabsContent>
            <TabsContent value="plugins">
              <PluginsTab />
            </TabsContent>
          </Tabs>
        </div>
      </QueryClientProvider>
    </trpc.Provider>
  );
}
