"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import { signOut } from "next-auth/react";
import superjson from "superjson";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";

import { trpc, type RouterOutputs } from "./client";
import { pluginTrpcUrl } from "@repo/plugin-contract";
import { Slot } from "@repo/plugin-contract/slots";
import { PLUGIN_ID, PROFILE_SECTIONS_SLOT } from "./id";

export function ProfilePage() {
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
        <div className="flex max-w-lg flex-col gap-6 p-6">
          <div>
            <h1 className="text-xl font-semibold">Profile</h1>
            <p className="text-muted-foreground text-sm">
              Manage your own account. No admin permissions required.
            </p>
          </div>
          <ProfilePageInner />
        </div>
      </QueryClientProvider>
    </trpc.Provider>
  );
}

function ProfilePageInner() {
  const meQuery = trpc.me.useQuery();

  if (meQuery.isLoading) {
    return <p className="text-muted-foreground text-sm">Loading…</p>;
  }
  if (meQuery.error || !meQuery.data) {
    return (
      <p className="text-destructive text-sm">
        {meQuery.error?.message ?? "Could not load your profile."}
      </p>
    );
  }

  return (
    <>
      <ProfileDetailsCard user={meQuery.data} />
      {/* Other plugins' cards (ADR-005), e.g. Habits' streaks. */}
      <Slot name={PROFILE_SECTIONS_SLOT} className="flex flex-col gap-6" />
      <PasswordCard />
      <SessionCard />
    </>
  );
}

type Me = RouterOutputs["me"];

function ProfileDetailsCard({ user }: { user: Me }) {
  const [name, setName] = useState(user.name ?? "");
  const [email, setEmail] = useState(user.email ?? "");
  const utils = trpc.useUtils();

  // Reset the form when the saved profile changes (e.g. after a save
  // refetches `me`). Done during render rather than in an effect, which would
  // render once with stale values first — see
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  const [syncedUser, setSyncedUser] = useState({ name: user.name, email: user.email });
  if (syncedUser.name !== user.name || syncedUser.email !== user.email) {
    setSyncedUser({ name: user.name, email: user.email });
    setName(user.name ?? "");
    setEmail(user.email ?? "");
  }

  const updateProfile = trpc.updateProfile.useMutation({
    onSuccess: () => utils.me.invalidate(),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Details</CardTitle>
        <CardDescription>Your name, email, and roles.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          id="profile-details-form"
          className="flex flex-col gap-4"
          onSubmit={e => {
            e.preventDefault();
            updateProfile.mutate({ name, email });
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-name">Name</Label>
            <Input id="profile-name" value={name} onChange={e => setName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-email">Email</Label>
            <Input
              id="profile-email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Roles</Label>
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
          </div>
          {updateProfile.error && (
            <p className="text-destructive text-sm">{updateProfile.error.message}</p>
          )}
          {updateProfile.isSuccess && (
            <p className="text-sm text-muted-foreground">Saved.</p>
          )}
        </form>
      </CardContent>
      <CardFooter>
        <Button type="submit" form="profile-details-form" disabled={updateProfile.isPending}>
          {updateProfile.isPending ? "Saving…" : "Save changes"}
        </Button>
      </CardFooter>
    </Card>
  );
}

function PasswordCard() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const changePassword = trpc.changePassword.useMutation({
    onSuccess: () => {
      setCurrentPassword("");
      setNewPassword("");
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Password</CardTitle>
        <CardDescription>Change your password. You&apos;ll need your current one.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          id="profile-password-form"
          className="flex flex-col gap-4"
          onSubmit={e => {
            e.preventDefault();
            changePassword.mutate({ currentPassword, newPassword });
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="current-password">Current password</Label>
            <Input
              id="current-password"
              type="password"
              value={currentPassword}
              onChange={e => setCurrentPassword(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              minLength={8}
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              required
            />
          </div>
          {changePassword.error && (
            <p className="text-destructive text-sm">{changePassword.error.message}</p>
          )}
          {changePassword.isSuccess && (
            <p className="text-sm text-muted-foreground">Password updated.</p>
          )}
        </form>
      </CardContent>
      <CardFooter>
        <Button type="submit" form="profile-password-form" disabled={changePassword.isPending}>
          {changePassword.isPending ? "Saving…" : "Change password"}
        </Button>
      </CardFooter>
    </Card>
  );
}

function SessionCard() {
  const [isSigningOut, setIsSigningOut] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Session</CardTitle>
        <CardDescription>Sign out of your account on this device.</CardDescription>
      </CardHeader>
      <CardFooter>
        <Button
          type="button"
          variant="outline"
          disabled={isSigningOut}
          onClick={() => {
            setIsSigningOut(true);
            void signOut({ callbackUrl: "/login" });
          }}
        >
          {isSigningOut ? "Signing out…" : "Sign out"}
        </Button>
      </CardFooter>
    </Card>
  );
}
