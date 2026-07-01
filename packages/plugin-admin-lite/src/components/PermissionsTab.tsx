"use client";

import { useState } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";

import { Button } from "@repo/ui/components/button";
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

type Permission = RouterOutputs["permissions"]["list"][number];

export function PermissionsTab() {
  const canManage = useHasPermission("admin.permissions.manage");
  const permissionsQuery = trpc.permissions.list.useQuery();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">
          {permissionsQuery.data?.length ?? 0} permission(s)
        </p>
        {canManage && <PermissionFormDialog />}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Key</TableHead>
            <TableHead>Description</TableHead>
            <TableHead>Used by roles</TableHead>
            {canManage && <TableHead className="text-right">Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {permissionsQuery.data?.map(permission => (
            <TableRow key={permission.id}>
              <TableCell className="font-mono text-xs">{permission.key}</TableCell>
              <TableCell className="text-muted-foreground">
                {permission.description ?? "—"}
              </TableCell>
              <TableCell className="text-muted-foreground">{permission._count.roles}</TableCell>
              {canManage && (
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <PermissionFormDialog permission={permission} />
                    <DeletePermissionButton permission={permission} />
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {permissionsQuery.isLoading && (
        <p className="text-muted-foreground text-sm">Loading permissions…</p>
      )}
      {permissionsQuery.error && (
        <p className="text-destructive text-sm">{permissionsQuery.error.message}</p>
      )}
    </div>
  );
}

function PermissionFormDialog({ permission }: { permission?: Permission }) {
  const isEdit = Boolean(permission);
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(permission?.key ?? "");
  const [description, setDescription] = useState(permission?.description ?? "");
  const utils = trpc.useUtils();

  const create = trpc.permissions.create.useMutation({
    onSuccess: () => {
      void utils.permissions.list.invalidate();
      setOpen(false);
      setKey("");
      setDescription("");
    },
  });
  const update = trpc.permissions.update.useMutation({
    onSuccess: () => {
      void utils.permissions.list.invalidate();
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
            <Plus /> New permission
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit permission` : "Create permission"}</DialogTitle>
          <DialogDescription>
            Use a namespaced key, e.g. <code>my-plugin.access</code>.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={e => {
            e.preventDefault();
            if (isEdit) {
              update.mutate({
                id: permission!.id,
                key,
                description: description || undefined,
              });
            } else {
              create.mutate({ key, description: description || undefined });
            }
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="permission-key">Key</Label>
            <Input
              id="permission-key"
              value={key}
              onChange={e => setKey(e.target.value)}
              placeholder="my-plugin.access"
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="permission-description">Description</Label>
            <Input
              id="permission-description"
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
          </div>
          {mutation.error && (
            <p className="text-destructive text-sm">{mutation.error.message}</p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : isEdit ? "Save changes" : "Create permission"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeletePermissionButton({ permission }: { permission: Permission }) {
  const utils = trpc.useUtils();
  const deletePermission = trpc.permissions.delete.useMutation({
    onSuccess: () => utils.permissions.list.invalidate(),
  });

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Trash2 /> Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete permission “{permission.key}”?</AlertDialogTitle>
          <AlertDialogDescription>
            This also removes it from every role currently granting it. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {deletePermission.error && (
          <p className="text-destructive text-sm">{deletePermission.error.message}</p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => deletePermission.mutate({ id: permission.id })}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
