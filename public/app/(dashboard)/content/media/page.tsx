"use client";

import * as React from "react";
import {
  AlertTriangle,
  Grid,
  Image as ImageIcon,
  List,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { SearchInput } from "@/components/shared/SearchInput";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { siteConfig } from "@/lib/config/site.config";
import { cmsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatBytes, formatDate } from "@/lib/utils/formatters";
import type { MediaItem } from "@/types";

export default function ContentMediaLibraryPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { mediaItems, articles, events } = state.db;

  const [viewMode, setViewMode] = React.useState<"grid" | "list">("grid");
  const [query, setQuery] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<MediaItem | null>(
    null
  );

  const [fileName, setFileName] = React.useState("");
  const [url, setUrl] = React.useState("/logo/Songa Scholars Foundation Logo.png");
  const [alt, setAlt] = React.useState("");
  const [category, setCategory] = React.useState("Branding");
  const [source, setSource] = React.useState<MediaItem["source"]>("songa");
  const [attribution, setAttribution] = React.useState(
    "Songa Scholars Foundation"
  );
  const [sizeBytes, setSizeBytes] = React.useState(245000);
  const [saving, setSaving] = React.useState(false);

  const categories = React.useMemo(() => {
    const set = new Set<string>(["Branding", "Programs", "Events", "Stories"]);
    for (const item of mediaItems) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set);
  }, [mediaItems]);

  const usageMap = React.useMemo(() => {
    const map = new Map<string, string[]>();
    for (const item of mediaItems) {
      const refs: string[] = [];
      for (const a of articles) {
        if (a.coverImage === item.url) refs.push(`Article: ${a.title}`);
      }
      for (const e of events) {
        if (e.coverImage === item.url) refs.push(`Event: ${e.title}`);
      }
      map.set(item.url, refs);
    }
    return map;
  }, [articles, events, mediaItems]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return mediaItems.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.fileName.toLowerCase().includes(q) ||
        item.alt.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.attribution ?? "").toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, mediaItems, query]);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setSizeBytes(file.size || 180000);
    if (!alt.trim()) {
      setAlt(file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
    }
    toast.info(
      "File selected."
    );
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !fileName.trim() || !alt.trim() || !url.trim()) {
      toast.error("File name, preview path, and alt text are all required.");
      return;
    }
    setSaving(true);
    try {
      await cmsService.addMediaItem(
        {
          fileName: fileName.trim(),
          url: url.trim(),
          alt: alt.trim(),
          category,
          sizeBytes: Number(sizeBytes) || 120000,
          source,
          attribution: attribution.trim() || undefined,
        },
        user.id
      );
      toast.success("Media asset added to Media Library.");
      setFileName("");
      setAlt("");
      setUploadOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to add media item."
      );
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!user || !deleteTarget) return;
    await cmsService.deleteMediaItem(deleteTarget.id, user.id);
    toast.success(`Removed "${deleteTarget.fileName}" from Media Library.`);
    setDeleteTarget(null);
  };

  const deleteRefs = deleteTarget
    ? usageMap.get(deleteTarget.url) ?? []
    : [];

  return (
    <DashboardRouteGuard allowedRole="content_editor">
      <DashboardShell role="content_editor" pageTitle="Media Library">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[#64748B]">
            Manage approved photos, branding assets, accessibility alt text, and source attributions.
          </p>
          {siteConfig.demoMode && (
            <PrimaryButton type="button" onClick={() => setUploadOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Upload Media
            </PrimaryButton>
          )}
        </div>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search filename, alt text, attribution..."
            />
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-44" aria-label="Filter by category">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-1 rounded-[8px] border border-[#E5E7EB] bg-white p-1">
            <Button
              type="button"
              variant={viewMode === "grid" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
            >
              <Grid className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant={viewMode === "list" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setViewMode("list")}
              aria-label="List view"
            >
              <List className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <ImageIcon
                className="mb-3 h-10 w-10 text-[#64748B]"
                aria-hidden="true"
              />
              <p className="font-semibold text-[#14265B]">
                No matching media assets
              </p>
              <p className="mt-1 text-sm text-[#64748B]">
                Try clearing your filter. Images you upload to articles, events and courses show here.
              </p>
            </CardContent>
          </Card>
        ) : viewMode === "grid" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => {
              const refs = usageMap.get(item.url) ?? [];
              return (
                <Card key={item.id} className="overflow-hidden">
                  <div className="relative aspect-[16/10] bg-[#F5F6FA]">
                    <img
                      src={item.url}
                      alt={item.alt}
                      className="h-full w-full object-contain p-2"
                    />
                  </div>
                  <CardContent className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#14265B]">
                          {item.fileName}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {formatBytes(item.sizeBytes)} · Uploaded{" "}
                          {formatDate(item.uploadedAt)}
                        </p>
                      </div>
                      <Badge
                        variant={
                          item.source === "songa" ? "info" : "neutral"
                        }
                      >
                        {item.source === "songa" ? "Songa" : "Stock"}
                      </Badge>
                    </div>

                    <p className="line-clamp-2 text-xs text-[#1E293B]">
                      <span className="font-semibold">Alt:</span> {item.alt}
                    </p>
                    {item.attribution && (
                      <p className="text-xs text-[#64748B]">
                        Attribution: {item.attribution}
                      </p>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-medium text-[#64748B]">
                        {refs.length > 0
                          ? `In use (${refs.length})`
                          : item.category}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-[#B91C1C] hover:text-[#991B1B]"
                        onClick={() => setDeleteTarget(item)}
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card>
            <CardContent className="divide-y divide-[#E5E7EB] p-0">
              {filtered.map((item) => {
                const refs = usageMap.get(item.url) ?? [];
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-4"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={item.url}
                        alt={item.alt}
                        className="h-14 w-20 rounded-[8px] border border-[#E5E7EB] bg-[#F5F6FA] object-contain p-1"
                      />
                      <div>
                        <p className="font-semibold text-[#14265B]">
                          {item.fileName}
                        </p>
                        <p className="text-xs text-[#1E293B]">{item.alt}</p>
                        <p className="mt-0.5 text-xs text-[#64748B]">
                          {item.category} · {formatBytes(item.sizeBytes)} ·{" "}
                          {formatDate(item.uploadedAt)} · Source:{" "}
                          {item.source === "songa" ? "Songa" : "Stock"}
                          {item.attribution ? ` (${item.attribution})` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {refs.length > 0 && (
                        <Badge variant="warning">In use ({refs.length})</Badge>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-[#B91C1C] hover:text-[#991B1B]"
                        onClick={() => setDeleteTarget(item)}
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Add media</DialogTitle>
              <DialogDescription>
                Register an image asset in the local Media Library. Alt
                text is required for accessibility.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleUpload} className="space-y-4">
              <FormField
                label="Optional Local File Metadata Picker"
                id="med-file-picker"
              >
                <Input
                  id="med-file-picker"
                  type="file"
                  accept="image/*"
                  onChange={handleFilePick}
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="File Name" id="med-name" required>
                  <Input
                    id="med-name"
                    value={fileName}
                    onChange={(e) => setFileName(e.target.value)}
                    placeholder="e.g. workshop-kigali.jpg"
                    required
                  />
                </FormField>
                <FormField label="Category" id="med-cat">
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger id="med-cat">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <FormField label="Asset URL / Local Path" id="med-url" required>
                <Input
                  id="med-url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  required
                />
              </FormField>

              <FormField
                label="Accessible Alt Text"
                id="med-alt"
                required
                hint="Required for WCAG screen-reader compatibility."
              >
                <Input
                  id="med-alt"
                  value={alt}
                  onChange={(e) => setAlt(e.target.value)}
                  placeholder="Describe what appears in the image..."
                  required
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Source" id="med-source">
                  <Select
                    value={source}
                    onValueChange={(v) => setSource(v as MediaItem["source"])}
                  >
                    <SelectTrigger id="med-source">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="songa">Songa Official</SelectItem>
                      <SelectItem value="stock">Licensed Stock</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="Attribution" id="med-attr">
                  <Input
                    id="med-attr"
                    value={attribution}
                    onChange={(e) => setAttribution(e.target.value)}
                    placeholder="Photographer or stock source"
                  />
                </FormField>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <SecondaryButton
                  type="button"
                  onClick={() => setUploadOpen(false)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" disabled={saving}>
                  {saving ? "Adding..." : "Save to Media Library"}
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <ConfirmationDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(next) => !next && setDeleteTarget(null)}
          title="Delete Media Asset"
          description={
            deleteRefs.length > 0
              ? `Warning: "${deleteTarget?.fileName}" is currently used in ${deleteRefs.length} item(s) (${deleteRefs.join(", ")}). Removing it may leave a broken preview in those items.`
              : `Are you sure you want to remove "${deleteTarget?.fileName}" from the platform Media Library?`
          }
          confirmLabel="Delete Asset"
          variant="destructive"
          onConfirm={confirmDelete}
        />

        {deleteTarget && deleteRefs.length > 0 && (
          <div className="sr-only" aria-live="polite">
            <AlertTriangle /> Media asset is in use.
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
