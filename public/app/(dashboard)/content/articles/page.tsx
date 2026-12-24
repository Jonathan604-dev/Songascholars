"use client";

import * as React from "react";
import { Eye, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { DataTable } from "@/components/shared/DataTable";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cmsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { Article } from "@/types";

export default function ContentArticlesPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { articles, mediaItems } = state.db;

  const [editOpen, setEditOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Article | null>(null);
  const [previewArticle, setPreviewArticle] = React.useState<Article | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = React.useState<Article | null>(null);

  const [title, setTitle] = React.useState("");
  const [category, setCategory] =
    React.useState<Article["category"]>("Announcements");
  const [status, setStatus] = React.useState<Article["status"]>("draft");
  const [publishAt, setPublishAt] = React.useState("");
  const [coverImage, setCoverImage] = React.useState(
    mediaItems[0]?.url ?? "/images/placeholder-program.svg"
  );
  const [excerpt, setExcerpt] = React.useState("");
  const [body, setBody] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const openNew = () => {
    setEditing(null);
    setTitle("");
    setCategory("Announcements");
    setStatus("draft");
    setPublishAt(new Date().toISOString().slice(0, 16));
    setCoverImage(mediaItems[0]?.url ?? "/images/placeholder-program.svg");
    setExcerpt("");
    setBody("");
    setEditOpen(true);
  };

  const openEdit = (art: Article) => {
    setEditing(art);
    setTitle(art.title);
    setCategory(art.category);
    setStatus(art.status);
    setPublishAt((art.publishAt ?? new Date().toISOString()).slice(0, 16));
    setCoverImage(art.coverImage ?? "/images/placeholder-program.svg");
    setExcerpt(art.excerpt);
    setBody(art.body);
    setEditOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !excerpt.trim() || !body.trim()) {
      toast.error("Title, excerpt, and article body are required.");
      return;
    }
    setSaving(true);
    try {
      await cmsService.saveArticle(
        {
          id: editing?.id,
          title: title.trim(),
          category,
          status,
          publishAt: publishAt
            ? new Date(publishAt).toISOString()
            : new Date().toISOString(),
          coverImage,
          excerpt: excerpt.trim(),
          body: body.trim(),
          authorId: editing?.authorId ?? user.id,
          authorPublicTitle: "Songa Communications",
        },
        user.id
      );
      toast.success(
        `Article ${status === "published" ? "published to /news" : `saved (${status})`}.`
      );
      setEditOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Article, unknown>[] = [
    { accessorKey: "title", header: "Title" },
    { accessorKey: "category", header: "Category" },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "publishAt",
      header: "Publish Date",
      cell: ({ row }) => formatDate(row.original.publishAt),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="content_editor">
      <DashboardShell role="content_editor" pageTitle="News & Articles">
        <div className="space-y-4">
          <div className="flex justify-end">
            <PrimaryButton size="sm" onClick={openNew}>
              <Plus className="h-4 w-4" />
              <span>New Article</span>
            </PrimaryButton>
          </div>

          <DataTable
            data={articles}
            columns={columns}
            compact={state.compactTables}
            searchPlaceholder="Search articles..."
            rowActions={(art) => (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPreviewArticle(art)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Preview</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => openEdit(art)}
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Delete ${art.title}`}
                  onClick={() => setDeleteTarget(art)}
                >
                  <Trash2 className="h-4 w-4 text-[#B91C1C]" />
                </Button>
              </div>
            )}
          />
        </div>

        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editing ? "Edit Article" : "Create Article"}
              </DialogTitle>
              <DialogDescription>
                Published articles appear on the public /news page immediately.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-3">
              <FormField id="art-title" label="Headline" required>
                <Input
                  id="art-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="art-cat" label="Category">
                  <Select
                    value={category}
                    onValueChange={(v) => setCategory(v as Article["category"])}
                  >
                    <SelectTrigger id="art-cat">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[
                        "Announcements",
                        "Programs",
                        "Opportunities",
                        "Stories",
                        "Tech Sisters",
                        "Leadership",
                      ].map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField id="art-status" label="Status">
                  <Select
                    value={status}
                    onValueChange={(v) => setStatus(v as Article["status"])}
                  >
                    <SelectTrigger id="art-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="scheduled">Scheduled</SelectItem>
                      <SelectItem value="published">Published</SelectItem>
                      <SelectItem value="archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField id="art-pub" label="Publish date/time">
                  <Input
                    id="art-pub"
                    type="datetime-local"
                    value={publishAt}
                    onChange={(e) => setPublishAt(e.target.value)}
                  />
                </FormField>
              </div>

              <FormField id="art-img" label="Cover image (Media Library)">
                <Select value={coverImage} onValueChange={setCoverImage}>
                  <SelectTrigger id="art-img">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {mediaItems.slice(0, 8).map((m) => (
                      <SelectItem key={m.id} value={m.url}>
                        {m.fileName} ({m.source})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="art-exc" label="Excerpt" required>
                <Textarea
                  id="art-exc"
                  rows={2}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                />
              </FormField>

              <FormField id="art-body" label="Body (paragraphs separated by blank lines)" required>
                <div className="mb-1 flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setBody((b) => `${b}\n\n• Bullet point item`)
                    }
                  >
                    + Bullet list
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setBody((b) => `${b}\n\nLearn more at songascholars.org`)
                    }
                  >
                    + Reference line
                  </Button>
                </div>
                <Textarea
                  id="art-body"
                  rows={6}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
              </FormField>

              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setEditOpen(false)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={saving}>
                  Save Article
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog
          open={Boolean(previewArticle)}
          onOpenChange={(open) => !open && setPreviewArticle(null)}
        >
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{previewArticle?.title}</DialogTitle>
              <DialogDescription>
                {previewArticle?.category} ·{" "}
                {previewArticle?.authorPublicTitle ?? "Songa Communications"}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-sm text-[#1E293B]">
              {previewArticle?.body.split("\n\n").map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </DialogContent>
        </Dialog>

        <ConfirmationDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          variant="destructive"
          title={`Delete "${deleteTarget?.title}"?`}
          description="This permanently removes the article from the platform CMS."
          confirmLabel="Delete article"
          onConfirm={async () => {
            if (!user || !deleteTarget) return;
            await cmsService.deleteArticle(deleteTarget.id, user.id);
            toast.success("Article deleted.");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
