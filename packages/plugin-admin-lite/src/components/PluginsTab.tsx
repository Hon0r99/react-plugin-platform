"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";

import { Button } from "@repo/ui/components/button";
import { Badge } from "@repo/ui/components/badge";
import { Checkbox } from "@repo/ui/components/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/components/dialog";

import { trpc, type RouterOutputs } from "../client";
import { useHasPermission } from "../hooks/useHasPermission";

type Plugin = RouterOutputs["plugins"]["list"][number];
type Role = RouterOutputs["roles"]["list"][number];

export function PluginsTab() {
  const canManage = useHasPermission("admin.plugins.manage");
  const pluginsQuery = trpc.plugins.list.useQuery();
  const rolesQuery = trpc.roles.list.useQuery();

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        Switch plugins on or off without a deploy, or limit them to some roles. A disabled
        plugin disappears from the menu, its pages and API refuse requests, and its data is
        kept until you switch it back on.
      </p>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Plugin</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Available to</TableHead>
            {canManage && <TableHead className="text-right">Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {pluginsQuery.data?.map(plugin => (
            <TableRow key={plugin.id}>
              <TableCell>
                <div className="font-medium">{plugin.name}</div>
                <div className="text-muted-foreground text-xs">
                  {plugin.id} · v{plugin.version}
                </div>
              </TableCell>
              <TableCell>
                {plugin.alwaysEnabled ? (
                  <Badge variant="secondary">Always on</Badge>
                ) : plugin.enabled ? (
                  <Badge>Enabled</Badge>
                ) : (
                  <Badge variant="outline">Disabled</Badge>
                )}
              </TableCell>
              <TableCell>
                {!plugin.enabled ? (
                  <span className="text-muted-foreground text-xs">nobody</span>
                ) : plugin.roles.length === 0 ? (
                  <span className="text-muted-foreground text-xs">everyone</span>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {plugin.roles.map(role => (
                      <Badge key={role.id} variant="outline">
                        {role.name}
                      </Badge>
                    ))}
                  </div>
                )}
              </TableCell>
              {canManage && (
                <TableCell>
                  <div className="flex justify-end">
                    {!plugin.alwaysEnabled && (
                      <EditPluginDialog plugin={plugin} roles={rolesQuery.data ?? []} />
                    )}
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {pluginsQuery.isLoading && (
        <p className="text-muted-foreground text-sm">Loading plugins…</p>
      )}
      {pluginsQuery.error && (
        <p className="text-destructive text-sm">{pluginsQuery.error.message}</p>
      )}
    </div>
  );
}

function EditPluginDialog({ plugin, roles }: { plugin: Plugin; roles: Role[] }) {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(plugin.enabled);
  const [roleIds, setRoleIds] = useState<Set<string>>(
    () => new Set(plugin.roles.map(r => r.id))
  );
  const utils = trpc.useUtils();
  const router = useRouter();

  const update = trpc.plugins.update.useMutation({
    onSuccess: () => {
      void utils.plugins.list.invalidate();
      void utils.roles.list.invalidate();
      // The sidebar and dashboard are rendered by the host on the server;
      // refresh them so the change shows without a reload.
      router.refresh();
      setOpen(false);
    },
  });

  function reset() {
    setEnabled(plugin.enabled);
    setRoleIds(new Set(plugin.roles.map(r => r.id)));
    update.reset();
  }

  function toggleRole(id: string, checked: boolean) {
    setRoleIds(prev => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (next) reset();
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Pencil /> Edit
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{plugin.name}</DialogTitle>
          <DialogDescription>
            Changes apply on the next page load or API call. Users with the page already
            open will see errors from it until they navigate away.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={e => {
            e.preventDefault();
            update.mutate({ pluginId: plugin.id, enabled, roleIds: [...roleIds] });
          }}
        >
          <label className="flex items-center gap-2 text-sm font-medium">
            <Checkbox checked={enabled} onCheckedChange={v => setEnabled(v === true)} />
            Enabled
          </label>

          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">Only for these roles</p>
            <p className="text-muted-foreground text-xs">
              Leave all unchecked to make it available to everyone.
            </p>
            <div className="flex max-h-60 flex-col gap-2 overflow-y-auto">
              {roles.map(role => (
                <label key={role.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={roleIds.has(role.id)}
                    disabled={!enabled}
                    onCheckedChange={v => toggleRole(role.id, v === true)}
                  />
                  {role.name}
                </label>
              ))}
            </div>
          </div>

          {update.error && <p className="text-destructive text-sm">{update.error.message}</p>}
          <DialogFooter>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
