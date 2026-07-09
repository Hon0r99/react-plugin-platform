"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { Plus, Shield, KeyRound } from "lucide-react";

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

import { trpc, type RouterOutputs } from "../client";
import { useHasPermission } from "../hooks/useHasPermission";

type User = RouterOutputs["users"]["list"]["items"][number];
type Role = RouterOutputs["roles"]["list"][number];

export function UsersTab() {
  const canManage = useHasPermission("admin.users.manage");
  const [page, setPage] = useState(1);
  const usersQuery = trpc.users.list.useQuery({ page });
  const rolesQuery = trpc.roles.list.useQuery();

  const users = usersQuery.data?.items ?? [];
  const totalCount = usersQuery.data?.totalCount ?? 0;
  const pageSize = usersQuery.data?.pageSize ?? 1;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">{totalCount} user(s)</p>
        {canManage && (
          <CreateUserDialog roles={rolesQuery.data ?? []} onCreated={() => setPage(1)} />
        )}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Roles</TableHead>
            <TableHead>Created</TableHead>
            {canManage && <TableHead className="text-right">Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map(user => (
            <TableRow key={user.id}>
              <TableCell className="font-medium">{user.name ?? "—"}</TableCell>
              <TableCell>{user.email}</TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  {user.roles.length === 0 && (
                    <span className="text-muted-foreground text-xs">no roles</span>
                  )}
                  {user.roles.map(r => (
                    <Badge key={r.role.id} variant="secondary">
                      {r.role.name}
                    </Badge>
                  ))}
                </div>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {user.createdAt.toLocaleDateString()}
              </TableCell>
              {canManage && (
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <ManageRolesDialog user={user} roles={rolesQuery.data ?? []} />
                    <ResetPasswordDialog user={user} />
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {usersQuery.isLoading && (
        <p className="text-muted-foreground text-sm">Loading users…</p>
      )}
      {usersQuery.error && (
        <p className="text-destructive text-sm">{usersQuery.error.message}</p>
      )}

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

function CreateUserDialog({ roles, onCreated }: { roles: Role[]; onCreated?: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const utils = trpc.useUtils();

  const create = trpc.users.create.useMutation({
    onSuccess: () => {
      void utils.users.list.invalidate();
      onCreated?.();
      setOpen(false);
      setName("");
      setEmail("");
      setPassword("");
      setRoleIds([]);
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (!next) create.reset();
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus /> New user
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create user</DialogTitle>
          <DialogDescription>
            Creates an account with a password. The user can sign in immediately.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={e => {
            e.preventDefault();
            create.mutate({ name, email, password, roleIds });
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-user-name">Name</Label>
            <Input
              id="new-user-name"
              value={name}
              onChange={e => setName(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-user-email">Email</Label>
            <Input
              id="new-user-email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-user-password">Password</Label>
            <Input
              id="new-user-password"
              type="password"
              minLength={8}
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Roles</Label>
            <div className="flex flex-col gap-2">
              {roles.map(role => (
                <label key={role.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={roleIds.includes(role.id)}
                    onCheckedChange={checked =>
                      setRoleIds(prev =>
                        checked === true
                          ? [...prev, role.id]
                          : prev.filter(id => id !== role.id)
                      )
                    }
                  />
                  {role.name}
                </label>
              ))}
              {roles.length === 0 && (
                <p className="text-muted-foreground text-xs">No roles yet.</p>
              )}
            </div>
          </div>
          {create.error && <p className="text-destructive text-sm">{create.error.message}</p>}
          <DialogFooter>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? "Creating…" : "Create user"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ManageRolesDialog({ user, roles }: { user: User; roles: Role[] }) {
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);
  const utils = trpc.useUtils();

  const assignedRoleIds = new Set(user.roles.map(r => r.role.id));
  const isSelf = user.id === session?.userId;

  const assign = trpc.users.assignRole.useMutation({
    onSuccess: () => utils.users.list.invalidate(),
  });
  const remove = trpc.users.removeRole.useMutation({
    onSuccess: () => utils.users.list.invalidate(),
  });

  const error = assign.error?.message ?? remove.error?.message;
  const pending = assign.isPending || remove.isPending;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Shield /> Roles
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Roles for {user.name ?? user.email}</DialogTitle>
          <DialogDescription>Toggle which roles this user has.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          {roles.map(role => {
            const checked = assignedRoleIds.has(role.id);
            const lockedSelfAdmin = isSelf && role.name === "admin" && checked;
            return (
              <label key={role.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={checked}
                  disabled={pending || lockedSelfAdmin}
                  onCheckedChange={value => {
                    if (value === true) assign.mutate({ userId: user.id, roleId: role.id });
                    else remove.mutate({ userId: user.id, roleId: role.id });
                  }}
                />
                {role.name}
                {lockedSelfAdmin && (
                  <span className="text-muted-foreground text-xs">(your own admin role)</span>
                )}
              </label>
            );
          })}
          {roles.length === 0 && (
            <p className="text-muted-foreground text-xs">No roles yet — create one first.</p>
          )}
        </div>
        {error && <p className="text-destructive text-sm">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");

  const resetPassword = trpc.users.resetPassword.useMutation({
    onSuccess: () => {
      setOpen(false);
      setPassword("");
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (!next) resetPassword.reset();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <KeyRound /> Password
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset password for {user.name ?? user.email}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={e => {
            e.preventDefault();
            resetPassword.mutate({ userId: user.id, newPassword: password });
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reset-password">New password</Label>
            <Input
              id="reset-password"
              type="password"
              minLength={8}
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
          </div>
          {resetPassword.error && (
            <p className="text-destructive text-sm">{resetPassword.error.message}</p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={resetPassword.isPending}>
              {resetPassword.isPending ? "Saving…" : "Reset password"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
