"use client";

import { useState } from "react";
import { Plus, Pencil, KeyRound, Trash2 } from "lucide-react";

import { Button } from "@repo/ui/components/button";
import { Badge } from "@repo/ui/components/badge";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@repo/ui/components/alert-dialog";

import { trpc, type RouterOutputs } from "../client";
import { useHasPermission } from "../hooks/useHasPermission";

type Role = RouterOutputs["roles"]["list"][number];
type Permission = RouterOutputs["permissions"]["list"][number];

export function RolesTab() {
  const canManage = useHasPermission("admin.roles.manage");
  const rolesQuery = trpc.roles.list.useQuery();
  const permissionsQuery = trpc.permissions.list.useQuery();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">{rolesQuery.data?.length ?? 0} role(s)</p>
        {canManage && <RoleFormDialog />}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Description</TableHead>
            <TableHead>Permissions</TableHead>
            <TableHead>Users</TableHead>
            {canManage && <TableHead className="text-right">Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rolesQuery.data?.map(role => (
            <TableRow key={role.id}>
              <TableCell className="font-medium">{role.name}</TableCell>
              <TableCell className="text-muted-foreground">
                {role.description ?? "—"}
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  {role.permissions.length === 0 && (
                    <span className="text-muted-foreground text-xs">none</span>
                  )}
                  {role.permissions.map(p => (
                    <Badge key={p.permission.id} variant="outline">
                      {p.permission.key}
                    </Badge>
                  ))}
                </div>
              </TableCell>
              <TableCell className="text-muted-foreground">{role._count.users}</TableCell>
              {canManage && (
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <RoleFormDialog role={role} />
                    <ManageRolePermissionsDialog
                      role={role}
                      permissions={permissionsQuery.data ?? []}
                    />
                    <DeleteRoleButton role={role} />
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {rolesQuery.isLoading && (
        <p className="text-muted-foreground text-sm">Loading roles…</p>
      )}
      {rolesQuery.error && (
        <p className="text-destructive text-sm">{rolesQuery.error.message}</p>
      )}
    </div>
  );
}

function RoleFormDialog({ role }: { role?: Role }) {
  const isEdit = Boolean(role);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const utils = trpc.useUtils();

  const create = trpc.roles.create.useMutation({
    onSuccess: () => {
      void utils.roles.list.invalidate();
      setOpen(false);
      setName("");
      setDescription("");
    },
  });
  const update = trpc.roles.update.useMutation({
    onSuccess: () => {
      void utils.roles.list.invalidate();
      setOpen(false);
    },
  });

  const mutation = isEdit ? update : create;

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (!next) mutation.reset();
      }}
    >
      <DialogTrigger asChild>
        {isEdit ? (
          <Button variant="outline" size="sm">
            <Pencil /> Edit
          </Button>
        ) : (
          <Button size="sm">
            <Plus /> New role
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit role: ${role!.name}` : "Create role"}</DialogTitle>
          <DialogDescription>
            A role groups permissions together and is assigned to users.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={e => {
            e.preventDefault();
            if (isEdit) {
              update.mutate({ id: role!.id, name, description: description || undefined });
            } else {
              create.mutate({ name, description: description || undefined });
            }
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="role-name">Name</Label>
            <Input id="role-name" value={name} onChange={e => setName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="role-description">Description</Label>
            <Input
              id="role-description"
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
          </div>
          {mutation.error && (
            <p className="text-destructive text-sm">{mutation.error.message}</p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : isEdit ? "Save changes" : "Create role"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ManageRolePermissionsDialog({
  role,
  permissions,
}: {
  role: Role;
  permissions: Permission[];
}) {
  const [open, setOpen] = useState(false);
  const utils = trpc.useUtils();

  const assignedIds = new Set(role.permissions.map(p => p.permission.id));

  const assign = trpc.roles.assignPermission.useMutation({
    onSuccess: () => utils.roles.list.invalidate(),
  });
  const remove = trpc.roles.removePermission.useMutation({
    onSuccess: () => utils.roles.list.invalidate(),
  });

  const error = assign.error?.message ?? remove.error?.message;
  const pending = assign.isPending || remove.isPending;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <KeyRound /> Permissions
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Permissions for {role.name}</DialogTitle>
          <DialogDescription>Toggle which permissions this role grants.</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-80 flex-col gap-3 overflow-y-auto">
          {permissions.map(permission => {
            const checked = assignedIds.has(permission.id);
            return (
              <label key={permission.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={checked}
                  disabled={pending}
                  onCheckedChange={value => {
                    if (value === true) {
                      assign.mutate({ roleId: role.id, permissionId: permission.id });
                    } else {
                      remove.mutate({ roleId: role.id, permissionId: permission.id });
                    }
                  }}
                />
                {permission.key}
              </label>
            );
          })}
          {permissions.length === 0 && (
            <p className="text-muted-foreground text-xs">
              No permissions yet — create one in the Permissions tab first.
            </p>
          )}
        </div>
        {error && <p className="text-destructive text-sm">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}

function DeleteRoleButton({ role }: { role: Role }) {
  const utils = trpc.useUtils();
  const deleteRole = trpc.roles.delete.useMutation({
    onSuccess: () => utils.roles.list.invalidate(),
  });
  const hasUsers = role._count.users > 0;
  const restrictsPlugins = role._count.pluginInstallations > 0;
  const blockedReason = hasUsers
    ? "Remove all users from this role before deleting it"
    : restrictsPlugins
      ? "This role restricts access to a plugin -- remove it in the Plugins tab first"
      : undefined;

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={Boolean(blockedReason)} title={blockedReason}>
          <Trash2 /> Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete role “{role.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the role and its permission assignments. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {deleteRole.error && (
          <p className="text-destructive text-sm">{deleteRole.error.message}</p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => deleteRole.mutate({ id: role.id })}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
