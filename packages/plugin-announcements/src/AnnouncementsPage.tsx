"use client";

import { useState } from "react";
import { Megaphone, Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";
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

import { trpc, type RouterOutputs } from "./client";
import { AnnouncementsProvider } from "./AnnouncementsProvider";
import { useHasPermission } from "./useHasPermission";

type Announcement = RouterOutputs["list"][number];

export function AnnouncementsPage() {
  return (
    <AnnouncementsProvider>
      <AnnouncementsPageInner />
    </AnnouncementsProvider>
  );
}

function AnnouncementsPageInner() {
  const canManage = useHasPermission("announcements.manage");

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Announcements</h1>
          <p className="text-muted-foreground text-sm">
            Visible to everyone. {canManage ? "You can post and manage these." : ""}
          </p>
        </div>
        {canManage && <AnnouncementFormDialog />}
      </div>
      <AnnouncementList canManage={canManage} />
    </div>
  );
}

function AnnouncementList({ canManage }: { canManage: boolean }) {
  const query = trpc.list.useQuery();

  if (query.isLoading) {
    return <p className="text-muted-foreground text-sm">Loading…</p>;
  }
  if (query.error) {
    return <p className="text-destructive text-sm">{query.error.message}</p>;
  }

  const announcements = query.data ?? [];

  if (announcements.length === 0) {
    return <p className="text-muted-foreground text-sm">No announcements yet.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {announcements.map(a => (
        <AnnouncementCard key={a.id} announcement={a} canManage={canManage} />
      ))}
    </div>
  );
}

function AnnouncementCard({
  announcement,
  canManage,
}: {
  announcement: Announcement;
  canManage: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Megaphone className="text-muted-foreground size-4 shrink-0" />
          <p className="text-sm font-medium">{announcement.title}</p>
        </div>
        {canManage && (
          <div className="flex gap-1">
            <AnnouncementFormDialog announcement={announcement} />
            <DeleteAnnouncementButton announcement={announcement} />
          </div>
        )}
      </div>
      <p className="text-muted-foreground text-sm whitespace-pre-wrap">{announcement.body}</p>
      <p className="text-muted-foreground text-xs">
        {announcement.author?.name ?? "Unknown"} ·{" "}
        {new Date(announcement.publishedAt).toLocaleString()}
      </p>
    </div>
  );
}

function AnnouncementFormDialog({ announcement }: { announcement?: Announcement }) {
  const isEdit = Boolean(announcement);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(announcement?.title ?? "");
  const [body, setBody] = useState(announcement?.body ?? "");
  const utils = trpc.useUtils();

  const create = trpc.create.useMutation({
    onSuccess: () => {
      void utils.list.invalidate();
      setOpen(false);
      setTitle("");
      setBody("");
    },
  });
  const update = trpc.update.useMutation({
    onSuccess: () => {
      void utils.list.invalidate();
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
          <Button variant="outline" size="icon-sm">
            <Pencil />
          </Button>
        ) : (
          <Button size="sm">
            <Plus /> New announcement
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit announcement" : "New announcement"}</DialogTitle>
          <DialogDescription>Visible to every signed-in user.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={e => {
            e.preventDefault();
            if (isEdit) {
              update.mutate({ id: announcement!.id, title, body });
            } else {
              create.mutate({ title, body });
            }
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="announcement-title">Title</Label>
            <Input
              id="announcement-title"
              value={title}
              onChange={e => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="announcement-body">Body</Label>
            <Textarea
              id="announcement-body"
              value={body}
              onChange={e => setBody(e.target.value)}
              required
            />
          </div>
          {mutation.error && <p className="text-destructive text-sm">{mutation.error.message}</p>}
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : isEdit ? "Save changes" : "Post"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteAnnouncementButton({ announcement }: { announcement: Announcement }) {
  const utils = trpc.useUtils();
  const deleteAnnouncement = trpc.delete.useMutation({
    onSuccess: () => utils.list.invalidate(),
  });

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="icon-sm">
          <Trash2 />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{announcement.title}”?</AlertDialogTitle>
          <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        {deleteAnnouncement.error && (
          <p className="text-destructive text-sm">{deleteAnnouncement.error.message}</p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => deleteAnnouncement.mutate({ id: announcement.id })}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
