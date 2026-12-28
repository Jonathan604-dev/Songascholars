"use client";

import * as React from "react";
import {
  Archive,
  Code2,
  Download,
  ExternalLink,
  FileImage,
  FileSpreadsheet,
  FileText,
  Link2,
  Paperclip,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { formatDate } from "@/lib/utils/formatters";
import { runSoon } from "@/lib/utils/run-soon";

export interface LessonResourceRecord {
  id: string;
  lessonId: string;
  mediaId?: string | null;
  documentId?: string | null;
  fileName: string;
  description: string;
  fileType: string;
  sizeBytes: number;
  url?: string | null;
  allowDownload: boolean;
  createdAt: string;
}

interface LessonResourcesManagerProps {
  lessonId: string;
  onChanged?: () => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "External";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function inferTypeBadge(fileName: string, mimeOrType: string): string {
  const ext = fileName.split(".").pop()?.toUpperCase();
  if (ext && ext.length <= 5 && ext !== fileName.toUpperCase()) return ext;
  if (mimeOrType.includes("pdf")) return "PDF";
  if (mimeOrType.includes("word")) return "DOCX";
  if (mimeOrType.includes("presentation")) return "PPTX";
  if (mimeOrType.includes("zip")) return "ZIP";
  if (mimeOrType.includes("image")) return "IMG";
  return mimeOrType.toUpperCase().slice(0, 8) || "FILE";
}

function ResourceIcon({ fileType }: { fileType: string }) {
  const t = fileType.toLowerCase();
  if (t.includes("zip")) return <Archive className="h-4 w-4 text-amber-600" />;
  if (t.includes("image") || t.includes("png") || t.includes("jpg"))
    return <FileImage className="h-4 w-4 text-blue-600" />;
  if (t.includes("csv") || t.includes("xls"))
    return <FileSpreadsheet className="h-4 w-4 text-emerald-600" />;
  if (t.includes("json") || t.includes("code") || t.includes("txt"))
    return <Code2 className="h-4 w-4 text-[#14265B] dark:text-slate-200" />;
  if (t.includes("link")) return <Link2 className="h-4 w-4 text-[#EF863E]" />;
  return <FileText className="h-4 w-4 text-[#EF863E]" />;
}

const ACCEPTED_MIME_TYPES =
  ".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.zip,.txt,.csv,.json";

export function LessonResourcesManager({
  lessonId,
  onChanged,
}: LessonResourcesManagerProps) {
  const [loading, setLoading] = React.useState(true);
  const [resources, setResources] = React.useState<LessonResourceRecord[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState(0);
  const [fileDescription, setFileDescription] = React.useState("");
  const [allowDownloadNew, setAllowDownloadNew] = React.useState(true);

  // External link resource form
  const [linkName, setLinkName] = React.useState("");
  const [linkUrl, setLinkUrl] = React.useState("");
  const [linkDesc, setLinkDesc] = React.useState("");
  const [savingLink, setSavingLink] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const loadResources = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await liveCoordinatorApi.listLessonResources<{
        items: LessonResourceRecord[];
      }>(lessonId);
      setResources(res?.items ?? []);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load lesson resources."
      );
    } finally {
      setLoading(false);
    }
  }, [lessonId]);

  React.useEffect(() => runSoon(() => {
    void loadResources();
  }), [loadResources]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const mimeType = file.type || "application/octet-stream";
    setUploading(true);
    setUploadProgress(15);
    try {
      const presigned = await liveCoordinatorApi.presignMediaUpload({
        purpose: "document",
        fileName: file.name,
        mimeType,
        sizeBytes: file.size,
        category: "lesson_resource",
      });
      setUploadProgress(40);

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", presigned.uploadUrl, true);
        xhr.setRequestHeader("Content-Type", mimeType);
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            setUploadProgress(Math.min(90, Math.round(40 + (evt.loaded / evt.total) * 50)));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Storage upload failed (${xhr.status})`));
        };
        xhr.onerror = () => reject(new Error("Network error uploading file"));
        xhr.send(file);
      });

      await liveCoordinatorApi.confirmMediaUpload({
        purpose: "document",
        recordId: presigned.recordId,
      });

      await liveCoordinatorApi.createLessonResource(lessonId, {
        fileName: file.name,
        ...(fileDescription.trim() ? { description: fileDescription.trim() } : {}),
        fileType: inferTypeBadge(file.name, mimeType),
        sizeBytes: file.size,
        documentId: presigned.recordId,
        allowDownload: allowDownloadNew,
      });

      setUploadProgress(100);
      setFileDescription("");
      await invalidateEntityCache("learning");
      await loadResources();
      if (onChanged) await onChanged();
      toast.success(`"${file.name}" attached to lesson.`);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "File upload failed. Supported: PDF, DOCX, PPTX, PNG, JPG, ZIP, TXT, CSV, JSON."
      );
    } finally {
      setUploading(false);
      setUploadProgress(0);
      e.target.value = "";
    }
  };

  const handleAddLinkResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkName.trim() || !linkUrl.trim()) {
      toast.error("Please provide both resource name and URL.");
      return;
    }
    try {
      new URL(linkUrl.trim());
    } catch {
      toast.error("Please enter a valid URL starting with https://");
      return;
    }

    setSavingLink(true);
    try {
      await liveCoordinatorApi.createLessonResource(lessonId, {
        fileName: linkName.trim(),
        ...(linkDesc.trim() ? { description: linkDesc.trim() } : {}),
        fileType: inferTypeBadge(linkName.trim(), "link"),
        sizeBytes: 0,
        url: linkUrl.trim(),
        allowDownload: allowDownloadNew,
      });
      setLinkName("");
      setLinkUrl("");
      setLinkDesc("");
      await invalidateEntityCache("learning");
      await loadResources();
      if (onChanged) await onChanged();
      toast.success("Resource link attached.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not attach resource link."
      );
    } finally {
      setSavingLink(false);
    }
  };

  const handleToggleDownload = async (resource: LessonResourceRecord, next: boolean) => {
    setBusyId(resource.id);
    try {
      await liveCoordinatorApi.updateLessonResource(resource.id, {
        allowDownload: next,
      });
      setResources((prev) =>
        prev.map((r) => (r.id === resource.id ? { ...r, allowDownload: next } : r))
      );
      await invalidateEntityCache("learning");
      toast.success(
        next ? "Downloads enabled for learners." : "Downloads restricted to view-only."
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update download permission."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenResource = async (resource: LessonResourceRecord) => {
    if (resource.url) {
      window.open(resource.url, "_blank", "noopener,noreferrer");
      return;
    }
    if (resource.documentId) {
      setBusyId(resource.id);
      try {
        const res = await liveCoordinatorApi.getDocumentDownloadUrl(
          resource.documentId
        );
        window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not generate download link."
        );
      } finally {
        setBusyId(null);
      }
    }
  };

  const handleDelete = async (resource: LessonResourceRecord) => {
    setBusyId(resource.id);
    try {
      await liveCoordinatorApi.deleteLessonResource(resource.id);
      await invalidateEntityCache("learning");
      await loadResources();
      if (onChanged) await onChanged();
      toast.success(`Removed "${resource.fileName}".`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not remove resource."
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Upload File */}
      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100 flex items-center gap-1.5">
              <Paperclip className="h-3.5 w-3.5 text-[#EF863E]" />
              Upload a file students can download
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Supports PDF, DOCX, PPTX, Images, Code/Text, CSV, JSON, and ZIP archives.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#EF863E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C26227]">
            <Upload className="h-3.5 w-3.5" />
            <span>{uploading ? `Uploading ${uploadProgress}%` : "Choose File"}</span>
            <input
              type="file"
              accept={ACCEPTED_MIME_TYPES}
              className="hidden"
              disabled={uploading}
              onChange={handleFileUpload}
            />
          </label>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 items-center">
          <Input
            value={fileDescription}
            onChange={(e) => setFileDescription(e.target.value)}
            placeholder="Optional file description (e.g. Starter workbook PDF)"
            className="bg-white dark:bg-slate-900 text-xs"
          />
          <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5">
            <span className="text-xs text-slate-700 dark:text-slate-300">
              Allow learners to download
            </span>
            <Switch
              checked={allowDownloadNew}
              onCheckedChange={setAllowDownloadNew}
            />
          </div>
        </div>

        {uploading && (
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className="h-full bg-[#EF863E] transition-all"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        )}
      </div>

      {/* Or Attach External Resource URL */}
      <form
        onSubmit={handleAddLinkResource}
        className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5"
      >
        <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100">
          Or Attach External Resource Link (Google Drive, GitHub, Docs, PDF URL)
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input
            value={linkName}
            onChange={(e) => setLinkName(e.target.value)}
            placeholder="Resource name (e.g. Slide Deck.pdf)"
            required
          />
          <Input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://..."
            required
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={linkDesc}
            onChange={(e) => setLinkDesc(e.target.value)}
            placeholder="Short description (optional)"
            className="flex-1 min-w-[200px]"
          />
          <PrimaryButton
            type="submit"
            size="sm"
            disabled={savingLink}
            className="gap-1"
          >
            <Plus className="h-3.5 w-3.5" />
            {savingLink ? "Attaching..." : "Attach Link"}
          </PrimaryButton>
        </div>
      </form>

      {/* Attached Resources List */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Attached Resources ({resources.length})
        </p>
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-14 w-full rounded-lg" />
            <Skeleton className="h-14 w-full rounded-lg" />
          </div>
        ) : resources.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No downloadable resources attached to this lesson yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
            {resources.map((res) => (
              <div
                key={res.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
                    <ResourceIcon fileType={res.fileType} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-semibold text-[#14265B] dark:text-slate-100 truncate">
                        {res.fileName}
                      </p>
                      <Badge variant="outline" className="text-[10px]">
                        {res.fileType}
                      </Badge>
                    </div>
                    {res.description && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        {res.description}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatBytes(res.sizeBytes)} · Uploaded{" "}
                      {formatDate(res.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1">
                    <span className="text-[11px] text-slate-600 dark:text-slate-300">
                      Download
                    </span>
                    <Switch
                      checked={res.allowDownload}
                      disabled={busyId === res.id}
                      onCheckedChange={(v) => void handleToggleDownload(res, v)}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === res.id}
                    onClick={() => void handleOpenResource(res)}
                    className="h-7 px-2 text-xs gap-1"
                  >
                    {res.url ? (
                      <ExternalLink className="h-3 w-3" />
                    ) : (
                      <Download className="h-3 w-3" />
                    )}
                    Open
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busyId === res.id}
                    onClick={() => void handleDelete(res)}
                    className="h-7 w-7 p-0 text-red-600"
                    title="Delete resource"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
