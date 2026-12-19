"use client";

import * as React from "react";
import {
  BookOpen,
  ClipboardCheck,
  Code2,
  ExternalLink,
  FileCheck2,
  FileText,
  Film,
  Layers,
  Lock,
  Paperclip,
  PlayCircle,
  Presentation,
  Save,
  Upload,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { CoverFlyerPicker } from "@/components/forms/CoverFlyerPicker";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { LessonResourcesManager } from "@/features/coordinators/LessonResourcesManager";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { cn } from "@/lib/utils/cn";

export type LessonTypeKey =
  | "video"
  | "text"
  | "pdf"
  | "slides"
  | "practical"
  | "link"
  | "mixed"
  | "document";

export interface ManagedLessonRecord {
  id: string;
  cohortId: string;
  chapterId?: string | null;
  title: string;
  type: LessonTypeKey;
  category: string;
  url?: string | null;
  mediaId?: string | null;
  moduleName: string;
  lessonOrder: number;
  description?: string | null;
  contentMarkdown?: string | null;
  videoThumbnailUrl?: string | null;
  videoTranscript?: string | null;
  videoCaptionsUrl?: string | null;
  practicalInstructions?: string | null;
  learningObjectives?: string[];
  isLocked?: boolean;
  durationMinutes?: number | null;
  resourceCount?: number;
  addedAt: string;
}

interface LessonEditorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cohortId: string;
  chapter: { id: string; title: string } | null;
  editingLesson: ManagedLessonRecord | null;
  initialTab?: "details" | "video" | "content" | "resources" | "assessments";
  nextLessonOrder: number;
  onAddQuiz?: (chapterId: string | null, lessonId: string) => void;
  onAddAssignment?: (chapterId: string | null, lessonId: string) => void;
  onSaved: () => Promise<void>;
}

const LESSON_TYPES: Array<{
  value: LessonTypeKey;
  label: string;
  category: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "video", label: "Video Lesson", category: "Video Lesson", icon: Video },
  { value: "text", label: "Text / Reading", category: "Text Lesson", icon: BookOpen },
  { value: "pdf", label: "PDF / Document", category: "PDF Lesson", icon: FileText },
  { value: "slides", label: "Presentation / Slides", category: "Slides", icon: Presentation },
  { value: "practical", label: "Practical Exercise", category: "Practical Exercise", icon: Code2 },
  { value: "link", label: "External Resource", category: "External Resource", icon: ExternalLink },
  { value: "mixed", label: "Mixed Content", category: "Mixed Lesson", icon: Layers },
];

function getEmbedUrl(rawUrl: string): { kind: "iframe" | "video" | "none"; src: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { kind: "none", src: "" };
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    if (host.includes("youtube.com")) {
      const vid = u.searchParams.get("v");
      if (vid) return { kind: "iframe", src: `https://www.youtube.com/embed/${vid}` };
      if (u.pathname.startsWith("/embed/")) return { kind: "iframe", src: trimmed };
    }
    if (host === "youtu.be") {
      const vid = u.pathname.replace(/^\/+/, "");
      if (vid) return { kind: "iframe", src: `https://www.youtube.com/embed/${vid}` };
    }
    if (host.includes("vimeo.com")) {
      const id = u.pathname.split("/").filter(Boolean).pop();
      if (id && /^\d+$/.test(id)) {
        return { kind: "iframe", src: `https://player.vimeo.com/video/${id}` };
      }
    }
    if (/\.(mp4|webm|ogv|ogg)(\?.*)?$/i.test(u.pathname) || trimmed.includes("/public_media/")) {
      return { kind: "video", src: trimmed };
    }
  } catch {
    return { kind: "none", src: "" };
  }
  return { kind: "none", src: "" };
}

function parseLines(raw: string): string[] {
  return raw
    .split(/\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function LessonEditorModal({
  open,
  onOpenChange,
  cohortId,
  chapter,
  editingLesson,
  initialTab = "details",
  nextLessonOrder,
  onAddQuiz,
  onAddAssignment,
  onSaved,
}: LessonEditorModalProps) {
  const [tab, setTab] = React.useState<
    "details" | "video" | "content" | "resources" | "assessments"
  >(initialTab);
  const [saving, setSaving] = React.useState(false);

  // Core lesson fields
  const [title, setTitle] = React.useState("");
  const [type, setType] = React.useState<LessonTypeKey>("video");
  const [description, setDescription] = React.useState("");
  const [durationMinutes, setDurationMinutes] = React.useState("15");
  const [objectivesText, setObjectivesText] = React.useState("");
  const [isLocked, setIsLocked] = React.useState(false);

  // Video / Media fields
  const [url, setUrl] = React.useState("");
  const [mediaId, setMediaId] = React.useState<string | null>(null);
  const [videoThumbnailUrl, setVideoThumbnailUrl] = React.useState("");
  const [videoCaptionsUrl, setVideoCaptionsUrl] = React.useState("");
  const [videoTranscript, setVideoTranscript] = React.useState("");
  const [uploadingVideo, setUploadingVideo] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState(0);

  // Reading & Practical Content fields
  const [contentMarkdown, setContentMarkdown] = React.useState("");
  const [practicalInstructions, setPracticalInstructions] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    setTab(editingLesson ? initialTab : "details");
    setUploadingVideo(false);
    setUploadProgress(0);

    if (editingLesson) {
      setTitle(editingLesson.title);
      setType(editingLesson.type === "document" ? "pdf" : editingLesson.type);
      setDescription(editingLesson.description ?? "");
      setDurationMinutes(
        editingLesson.durationMinutes ? String(editingLesson.durationMinutes) : "15"
      );
      setObjectivesText((editingLesson.learningObjectives ?? []).join("\n"));
      setIsLocked(Boolean(editingLesson.isLocked));
      setUrl(editingLesson.url ?? "");
      setMediaId(editingLesson.mediaId ?? null);
      setVideoThumbnailUrl(editingLesson.videoThumbnailUrl ?? "");
      setVideoCaptionsUrl(editingLesson.videoCaptionsUrl ?? "");
      setVideoTranscript(editingLesson.videoTranscript ?? "");
      setContentMarkdown(editingLesson.contentMarkdown ?? "");
      setPracticalInstructions(editingLesson.practicalInstructions ?? "");
    } else {
      setTitle("");
      setType("video");
      setDescription("");
      setDurationMinutes("15");
      setObjectivesText("");
      setIsLocked(false);
      setUrl("");
      setMediaId(null);
      setVideoThumbnailUrl("");
      setVideoCaptionsUrl("");
      setVideoTranscript("");
      setContentMarkdown("");
      setPracticalInstructions("");
    }
  }, [open, editingLesson, initialTab]);

  const handleVideoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ["video/mp4", "video/webm", "video/ogg", "video/quicktime"];
    if (!allowed.includes(file.type)) {
      toast.error("Please select an MP4, MOV, WebM, or OGG video file.");
      return;
    }
    if (file.size > 250 * 1024 * 1024) {
      toast.error("Video file exceeds the 250 MB limit.");
      return;
    }

    setUploadingVideo(true);
    setUploadProgress(15);
    try {
      const presigned = await liveCoordinatorApi.presignMediaUpload({
        purpose: "public_media",
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        category: "course_video",
        alt: title.trim() || file.name,
      });
      setUploadProgress(40);

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", presigned.uploadUrl, true);
        xhr.setRequestHeader("Content-Type", file.type);
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            const pct = Math.min(92, Math.round(40 + (evt.loaded / evt.total) * 52));
            setUploadProgress(pct);
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Storage upload failed (${xhr.status})`));
        };
        xhr.onerror = () => reject(new Error("Network error uploading video to storage"));
        xhr.send(file);
      });

      const confirmed = await liveCoordinatorApi.confirmMediaUpload({
        purpose: "public_media",
        recordId: presigned.recordId,
      });

      const finalUrl = confirmed.url || presigned.publicUrl || "";
      setMediaId(presigned.recordId);
      if (finalUrl) setUrl(finalUrl);
      setUploadProgress(100);
      toast.success("Video uploaded to Neon S3 storage.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Video upload failed. You can also paste a YouTube/Vimeo/MP4 URL."
      );
      setUploadProgress(0);
    } finally {
      setUploadingVideo(false);
      e.target.value = "";
    }
  };

  const persistSession = async (): Promise<string | null> => {
    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2) {
      toast.error("Session title must be at least 2 characters.");
      setTab("details");
      return null;
    }

    const trimmedUrl = url.trim();
    if (trimmedUrl) {
      try {
        new URL(trimmedUrl);
      } catch {
        toast.error("Please enter a valid URL starting with https://");
        setTab("video");
        return null;
      }
    }

    const trimmedCaptions = videoCaptionsUrl.trim();
    if (trimmedCaptions) {
      try {
        new URL(trimmedCaptions);
      } catch {
        toast.error("Please enter a valid Captions (.vtt) URL.");
        setTab("video");
        return null;
      }
    }

    const typeMeta = LESSON_TYPES.find((t) => t.value === type);
    const parsedDuration = Number.parseInt(durationMinutes, 10);
    const objectives = parseLines(objectivesText);

    setSaving(true);
    try {
      let savedLessonId = editingLesson?.id ?? null;
      if (editingLesson) {
        await liveCoordinatorApi.updateMaterial(editingLesson.id, {
          title: trimmedTitle,
          type,
          category: typeMeta?.category ?? "Course Lesson",
          description: description.trim() || null,
          url: trimmedUrl || null,
          mediaId: mediaId ?? null,
          contentMarkdown: contentMarkdown.trim() || null,
          videoThumbnailUrl: videoThumbnailUrl.trim() || null,
          videoTranscript: videoTranscript.trim() || null,
          videoCaptionsUrl: trimmedCaptions || null,
          practicalInstructions: practicalInstructions.trim() || null,
          learningObjectives: objectives,
          isLocked,
          durationMinutes:
            Number.isFinite(parsedDuration) && parsedDuration > 0
              ? parsedDuration
              : null,
        });
        toast.success(`Session "${trimmedTitle}" updated.`);
      } else {
        const created = (await liveCoordinatorApi.createMaterial({
          cohortId,
          ...(chapter ? { chapterId: chapter.id, moduleName: chapter.title } : {}),
          title: trimmedTitle,
          type,
          category: typeMeta?.category ?? "Course Lesson",
          lessonOrder: nextLessonOrder,
          ...(trimmedUrl ? { url: trimmedUrl } : {}),
          ...(mediaId ? { mediaId } : {}),
          ...(description.trim() ? { description: description.trim() } : {}),
          ...(contentMarkdown.trim() ? { contentMarkdown: contentMarkdown.trim() } : {}),
          ...(videoThumbnailUrl.trim()
            ? { videoThumbnailUrl: videoThumbnailUrl.trim() }
            : {}),
          ...(videoTranscript.trim() ? { videoTranscript: videoTranscript.trim() } : {}),
          ...(trimmedCaptions ? { videoCaptionsUrl: trimmedCaptions } : {}),
          ...(practicalInstructions.trim()
            ? { practicalInstructions: practicalInstructions.trim() }
            : {}),
          learningObjectives: objectives,
          isLocked,
          ...(Number.isFinite(parsedDuration) && parsedDuration > 0
            ? { durationMinutes: parsedDuration }
            : {}),
        })) as { id?: string } | null;
        savedLessonId = created?.id ? String(created.id) : null;
        toast.success(`Session "${trimmedTitle}" saved to database.`);
      }

      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await onSaved();
      return savedLessonId;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save session.");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = await persistSession();
    if (id) {
      onOpenChange(false);
    }
  };

  const handleSaveAndLaunchAssessment = async (kind: "quiz" | "assignment") => {
    const savedId = editingLesson?.id ?? (await persistSession());
    if (!savedId) return;
    if (kind === "quiz") {
      onAddQuiz?.(chapter?.id ?? null, savedId);
    } else {
      onAddAssignment?.(chapter?.id ?? null, savedId);
    }
  };

  const preview = React.useMemo(() => getEmbedUrl(url), [url]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#14265B] dark:text-slate-100">
            <Film className="h-5 w-5 text-[#EF863E]" />
            {editingLesson ? "Edit Lesson" : "Create New Lesson"}
            {chapter ? ` — ${chapter.title}` : ""}
          </DialogTitle>
          <DialogDescription>
            Build video, text, PDF, slides, practical, or mixed-content lessons with live video preview and Neon S3 streaming storage.
          </DialogDescription>
        </DialogHeader>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
          {(
            [
              { id: "details", label: "1. Session Info", icon: BookOpen },
              { id: "video", label: "2. Video & Media", icon: Video },
              { id: "content", label: "3. Reading & Practical", icon: FileText },
              { id: "resources", label: "4. Downloadable Files", icon: Paperclip },
              { id: "assessments", label: "5. Quizzes & Assessments", icon: ClipboardCheck },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? "bg-[#14265B] text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* TAB 1: LESSON INFO */}
          {tab === "details" && (
            <div className="space-y-4">
              <FormField id="lesson-title" label="Lesson Title" required>
                <Input
                  id="lesson-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Lesson 1: How Web Applications Work"
                  required
                />
              </FormField>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="lesson-type" label="Lesson Type" required>
                  <Select
                    value={type}
                    onValueChange={(v) => setType(v as LessonTypeKey)}
                  >
                    <SelectTrigger id="lesson-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LESSON_TYPES.map((lt) => (
                        <SelectItem key={lt.value} value={lt.value}>
                          {lt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="lesson-duration" label="Estimated Duration (minutes)">
                  <Input
                    id="lesson-duration"
                    type="number"
                    min={1}
                    max={600}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    placeholder="15"
                  />
                </FormField>
              </div>

              <FormField id="lesson-description" label="Lesson Summary / Description">
                <Textarea
                  id="lesson-description"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief overview of what this lesson teaches..."
                />
              </FormField>

              <FormField
                id="lesson-objectives"
                label="Learning Objectives (one per line)"
              >
                <Textarea
                  id="lesson-objectives"
                  rows={3}
                  value={objectivesText}
                  onChange={(e) => setObjectivesText(e.target.value)}
                  placeholder={
                    "Identify core frontend vs backend concepts\nBuild a clean HTML document structure"
                  }
                />
              </FormField>

              <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-slate-500" />
                  <div>
                    <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100">
                      Lock lesson until previous lesson is completed
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Controls sequential progression in the learner classroom.
                    </p>
                  </div>
                </div>
                <Switch checked={isLocked} onCheckedChange={setIsLocked} />
              </div>
            </div>
          )}

          {/* TAB 2: VIDEO & MEDIA */}
          {tab === "video" && (
            <div className="space-y-4">
              {/* Neon S3 Direct Video Upload */}
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100">
                      Upload Video File to Neon S3 (MP4, WebM, OGG — max 250 MB)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Videos stream directly from object storage and are never stored as blobs in PostgreSQL.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#EF863E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C26227]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingVideo ? `Uploading ${uploadProgress}%` : "Upload Video"}</span>
                    <input
                      type="file"
                      accept="video/mp4,video/quicktime,video/webm,video/ogg,.mov"
                      className="hidden"
                      disabled={uploadingVideo}
                      onChange={handleVideoFileSelect}
                    />
                  </label>
                </div>
                {uploadingVideo && (
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className="h-full bg-[#EF863E] transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}
              </div>

              <FormField
                id="lesson-url"
                label="Video / Resource URL (YouTube, Vimeo, S3 MP4, PDF, or Slides link)"
              >
                <Input
                  id="lesson-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or https://..."
                />
              </FormField>

              {/* Live Pre-Publish Video Preview */}
              {preview.kind !== "none" && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100 flex items-center gap-1.5">
                    <PlayCircle className="h-4 w-4 text-[#EF863E]" />
                    Live Pre-Publish Video Preview
                  </p>
                  <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-black aspect-video">
                    {preview.kind === "iframe" ? (
                      <iframe
                        src={preview.src}
                        title={title || "Video preview"}
                        className="h-full w-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    ) : (
                      <video
                        src={preview.src}
                        poster={videoThumbnailUrl || undefined}
                        controls
                        className="h-full w-full"
                      >
                        {videoCaptionsUrl && (
                          <track
                            kind="captions"
                            src={videoCaptionsUrl}
                            srcLang="en"
                            label="English"
                          />
                        )}
                      </video>
                    )}
                  </div>
                </div>
              )}

              <CoverFlyerPicker
                id="lesson-video-thumb"
                label="Video Thumbnail (optional)"
                value={videoThumbnailUrl}
                onChange={setVideoThumbnailUrl}
              />

              <FormField
                id="lesson-captions"
                label="Captions / Subtitles URL (.vtt, optional)"
              >
                <Input
                  id="lesson-captions"
                  type="url"
                  value={videoCaptionsUrl}
                  onChange={(e) => setVideoCaptionsUrl(e.target.value)}
                  placeholder="https://.../captions.vtt"
                />
              </FormField>

              <FormField
                id="lesson-transcript"
                label="Video Transcript (optional)"
                hint="Helps learners read along and search key concepts"
              >
                <Textarea
                  id="lesson-transcript"
                  rows={4}
                  value={videoTranscript}
                  onChange={(e) => setVideoTranscript(e.target.value)}
                  placeholder="Paste the spoken transcript or key time-stamped notes..."
                />
              </FormField>
            </div>
          )}

          {/* TAB 3: READING & PRACTICAL */}
          {tab === "content" && (
            <div className="space-y-4">
              <FormField
                id="lesson-markdown"
                label="Written Lesson Content (Text / Reading Notes)"
                hint="Displayed in the center classroom reader for Text, Mixed, or Video companion notes"
              >
                <Textarea
                  id="lesson-markdown"
                  rows={7}
                  value={contentMarkdown}
                  onChange={(e) => setContentMarkdown(e.target.value)}
                  placeholder="Write detailed reading notes, headings, key concepts, and lesson summary..."
                />
              </FormField>

              <FormField
                id="lesson-practical"
                label="Practical Exercise Instructions"
                hint="Step-by-step hands-on activity for learners"
              >
                <Textarea
                  id="lesson-practical"
                  rows={5}
                  value={practicalInstructions}
                  onChange={(e) => setPracticalInstructions(e.target.value)}
                  placeholder="1. Clone the starter project...\n2. Implement the responsive navigation bar..."
                />
              </FormField>
            </div>
          )}

          {tab !== "resources" && tab !== "assessments" && (
            <DialogFooter className="pt-2">
              <SecondaryButton
                type="button"
                onClick={() => onOpenChange(false)}
                disabled={saving || uploadingVideo}
              >
                Cancel
              </SecondaryButton>
              <PrimaryButton
                type="submit"
                disabled={saving || uploadingVideo}
                className="gap-1.5"
              >
                <Save className="h-4 w-4" />
                {saving
                  ? "Saving..."
                  : editingLesson
                  ? "Save Lesson Changes"
                  : "Add Lesson"}
              </PrimaryButton>
            </DialogFooter>
          )}
        </form>

        {/* TAB 4: DOWNLOADABLE RESOURCES (outside outer form to avoid nested forms) */}
        {tab === "resources" && (
          <div className="space-y-4">
            {editingLesson ? (
              <LessonResourcesManager
                lessonId={editingLesson.id}
                onChanged={onSaved}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-2">
                <Paperclip className="mx-auto h-7 w-7 text-slate-400" />
                <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                  Save this lesson first to attach downloadable files
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Once created, open the lesson&rsquo;s Files tab to upload PDFs, slides, DOCX, code, images, or ZIP resources to Neon S3.
                </p>
              </div>
            )}
            <DialogFooter className="pt-2">
              <SecondaryButton type="button" onClick={() => onOpenChange(false)}>
                Done
              </SecondaryButton>
            </DialogFooter>
          </div>
        )}

        {/* TAB 5: SESSION QUIZZES, ASSIGNMENTS & ASSESSMENT ACTIVITIES */}
        {tab === "assessments" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-3">
              <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                Attach Assessments Directly to This Session
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Create an auto-graded Quiz (with hidden answer keys until submitted) or a graded Assignment linked directly to this session.
                {!editingLesson
                  ? " Clicking a button below will save this session first and open the assessment builder."
                  : ""}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveAndLaunchAssessment("quiz")}
                  className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-left hover:border-[#EF863E] transition-colors"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EF863E]/15 text-[#C26227]">
                    <ClipboardCheck className="h-5 w-5" />
                  </span>
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-[#14265B] dark:text-slate-100">
                      {editingLesson ? "Create Session Quiz" : "Save Session & Create Quiz"}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Multiple choice, multi-select, true/false, fill-in-the-blank, matching &amp; short-answer with auto-grading.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveAndLaunchAssessment("assignment")}
                  className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-left hover:border-emerald-500 transition-colors"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                    <FileCheck2 className="h-5 w-5" />
                  </span>
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-[#14265B] dark:text-slate-100">
                      {editingLesson
                        ? "Create Session Assignment"
                        : "Save Session & Create Assignment"}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Written, practical project, coding, research, file upload, presentation, or group activity with rubric.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            <FormField
              id="lesson-practical-activity"
              label="Inline Practical Exercise / Session Activity (Optional)"
              hint="Displayed inside the classroom right below the session content"
            >
              <Textarea
                id="lesson-practical-activity"
                rows={4}
                value={practicalInstructions}
                onChange={(e) => setPracticalInstructions(e.target.value)}
                placeholder="Describe any hands-on exercise, reflection prompt, or practice activity for this session..."
              />
            </FormField>

            <DialogFooter className="pt-2">
              <SecondaryButton type="button" onClick={() => onOpenChange(false)}>
                Close
              </SecondaryButton>
              <PrimaryButton
                type="button"
                disabled={saving}
                onClick={async () => {
                  const id = await persistSession();
                  if (id) onOpenChange(false);
                }}
                className="gap-1.5"
              >
                <Save className="h-4 w-4" />
                {saving ? "Saving..." : "Save Session"}
              </PrimaryButton>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
