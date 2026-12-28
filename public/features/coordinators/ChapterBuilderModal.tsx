"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Code2,
  Copy,
  Edit3,
  ExternalLink,
  FileCheck2,
  FileText,
  GripVertical,
  Layers,
  Lock,
  Paperclip,
  PlayCircle,
  Plus,
  Presentation,
  Save,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { CoverFlyerPicker } from "@/components/forms/CoverFlyerPicker";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  LessonEditorModal,
  type LessonTypeKey,
  type ManagedLessonRecord,
} from "@/features/coordinators/LessonEditorModal";
import { AssignmentBuilderModal } from "@/features/coordinators/AssignmentBuilderModal";
import { QuizBuilderModal } from "@/features/coordinators/QuizBuilderModal";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { cn } from "@/lib/utils/cn";
import { runSoon } from "@/lib/utils/run-soon";

export interface CourseChapterRecord {
  id: string;
  cohortId: string;
  title: string;
  description: string;
  coverImageUrl?: string;
  learningObjectives: string[];
  chapterOrder: number;
  lessonCount: number;
  createdAt: string;
  updatedAt: string;
}

interface ChapterBuilderModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cohort: { id: string; name: string } | null;
  onChanged: () => Promise<void>;
}

function parseLines(raw: string): string[] {
  return raw
    .split(/\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function LessonTypeIcon({ type }: { type: LessonTypeKey }) {
  switch (type) {
    case "video":
      return <Video className="h-3.5 w-3.5 text-[#EF863E]" />;
    case "text":
      return <BookOpen className="h-3.5 w-3.5 text-[#14265B] dark:text-slate-200" />;
    case "slides":
      return <Presentation className="h-3.5 w-3.5 text-blue-600" />;
    case "practical":
      return <Code2 className="h-3.5 w-3.5 text-emerald-600" />;
    case "link":
      return <ExternalLink className="h-3.5 w-3.5 text-amber-600" />;
    case "mixed":
      return <Layers className="h-3.5 w-3.5 text-[#EF863E]" />;
    default:
      return <FileText className="h-3.5 w-3.5 text-[#14265B] dark:text-slate-200" />;
  }
}

export function ChapterBuilderModal({
  open,
  onOpenChange,
  cohort,
  onChanged,
}: ChapterBuilderModalProps) {
  const [loading, setLoading] = React.useState(false);
  const [chapters, setChapters] = React.useState<CourseChapterRecord[]>([]);
  const [lessons, setLessons] = React.useState<ManagedLessonRecord[]>([]);
  const [expandedIds, setExpandedIds] = React.useState<Record<string, boolean>>({});

  // Create / Edit Chapter form state
  const [showChapterForm, setShowChapterForm] = React.useState(false);
  const [editingChapterId, setEditingChapterId] = React.useState<string | null>(null);
  const [chapterTitle, setChapterTitle] = React.useState("");
  const [chapterDescription, setChapterDescription] = React.useState("");
  const [chapterCoverUrl, setChapterCoverUrl] = React.useState("");
  const [chapterObjectives, setChapterObjectives] = React.useState("");
  const [savingChapter, setSavingChapter] = React.useState(false);

  // Drag & drop reorder state
  const [draggedId, setDraggedId] = React.useState<string | null>(null);
  const [reordering, setReordering] = React.useState(false);

  // Phase 3 & 4: Full Lesson Editor Modal state
  const [lessonModalOpen, setLessonModalOpen] = React.useState(false);
  const [lessonTargetChapter, setLessonTargetChapter] = React.useState<{
    id: string;
    title: string;
  } | null>(null);
  const [editingLesson, setEditingLesson] = React.useState<ManagedLessonRecord | null>(null);
  const [lessonInitialTab, setLessonInitialTab] = React.useState<
    "details" | "video" | "content" | "resources"
  >("details");
  const [quizModalOpen, setQuizModalOpen] = React.useState(false);
  const [quizTargetContext, setQuizTargetContext] = React.useState<{
    chapterId?: string | null;
    lessonId?: string | null;
    autoCreate?: boolean;
  }>({});
  const [assignmentModalOpen, setAssignmentModalOpen] = React.useState(false);
  const [assignmentTargetContext, setAssignmentTargetContext] = React.useState<{
    chapterId?: string | null;
    lessonId?: string | null;
    autoCreate?: boolean;
  }>({});
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const openQuizBuilder = (
    chapterId?: string | null,
    lessonId?: string | null,
    autoCreate = false
  ) => {
    setQuizTargetContext({ chapterId: chapterId ?? null, lessonId: lessonId ?? null, autoCreate });
    setQuizModalOpen(true);
  };

  const openAssignmentBuilder = (
    chapterId?: string | null,
    lessonId?: string | null,
    autoCreate = false
  ) => {
    setAssignmentTargetContext({
      chapterId: chapterId ?? null,
      lessonId: lessonId ?? null,
      autoCreate,
    });
    setAssignmentModalOpen(true);
  };

  const cohortId = cohort?.id;
  const loadCurriculum = React.useCallback(async () => {
    if (!cohortId) return;
    setLoading(true);
    try {
      const [chapRes, matRes] = await Promise.all([
        liveCoordinatorApi.listChapters<{ items: CourseChapterRecord[] }>(cohortId),
        liveCoordinatorApi.listMaterials<{ items: Array<Record<string, unknown>> }>(
          cohortId
        ),
      ]);
      const loadedChapters = chapRes?.items ?? [];
      setChapters(loadedChapters);
      const loadedLessons: ManagedLessonRecord[] = (matRes?.items ?? []).map((m) => ({
        id: String(m.id),
        cohortId: String(m.cohort_id ?? cohortId),
        chapterId: m.chapter_id ? String(m.chapter_id) : null,
        title: String(m.title),
        type: String(m.type ?? "document") as LessonTypeKey,
        category: String(m.category ?? "Course Lesson"),
        url: m.url ? String(m.url) : null,
        mediaId: m.media_id ? String(m.media_id) : null,
        moduleName: String(m.module_name ?? "Chapter 1"),
        lessonOrder: Number(m.lesson_order ?? 1),
        description: m.description ? String(m.description) : null,
        contentMarkdown: m.content_markdown ? String(m.content_markdown) : null,
        videoThumbnailUrl: m.video_thumbnail_url ? String(m.video_thumbnail_url) : null,
        videoTranscript: m.video_transcript ? String(m.video_transcript) : null,
        videoCaptionsUrl: m.video_captions_url ? String(m.video_captions_url) : null,
        practicalInstructions: m.practical_instructions
          ? String(m.practical_instructions)
          : null,
        learningObjectives: Array.isArray(m.learning_objectives)
          ? (m.learning_objectives as unknown[]).map((o) => String(o))
          : [],
        isLocked: Boolean(m.is_locked ?? false),
        durationMinutes: m.duration_minutes ? Number(m.duration_minutes) : null,
        resourceCount: Number(m.resource_count ?? 0),
        addedAt: String(m.added_at ?? ""),
      }));
      setLessons(loadedLessons);

      setExpandedIds((prev) => {
        const next = { ...prev };
        for (const ch of loadedChapters) {
          if (next[ch.id] === undefined) next[ch.id] = true;
        }
        return next;
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load course chapters."
      );
    } finally {
      setLoading(false);
    }
  }, [cohortId]);

  React.useEffect(() => runSoon(() => {
    if (open && cohort?.id) {
      setShowChapterForm(false);
      setEditingChapterId(null);
      void loadCurriculum();
    }
  }), [open, cohort?.id, loadCurriculum]);

  const openNewChapterForm = () => {
    setEditingChapterId(null);
    setChapterTitle(`Chapter ${chapters.length + 1}: `);
    setChapterDescription("");
    setChapterCoverUrl("");
    setChapterObjectives("");
    setShowChapterForm(true);
  };

  const openEditChapterForm = (chapter: CourseChapterRecord) => {
    setEditingChapterId(chapter.id);
    setChapterTitle(chapter.title);
    setChapterDescription(chapter.description ?? "");
    setChapterCoverUrl(chapter.coverImageUrl ?? "");
    setChapterObjectives((chapter.learningObjectives ?? []).join("\n"));
    setShowChapterForm(true);
  };

  const handleSaveChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohort?.id) return;
    const trimmedTitle = chapterTitle.trim();
    if (trimmedTitle.length < 2) {
      toast.error("Chapter title must be at least 2 characters.");
      return;
    }

    setSavingChapter(true);
    try {
      const objectives = parseLines(chapterObjectives);
      if (editingChapterId) {
        await liveCoordinatorApi.updateChapter(editingChapterId, {
          title: trimmedTitle,
          description: chapterDescription.trim() || null,
          coverImageUrl: chapterCoverUrl.trim() || null,
          learningObjectives: objectives,
        });
        toast.success(`Chapter "${trimmedTitle}" updated.`);
      } else {
        await liveCoordinatorApi.createChapter({
          cohortId: cohort.id,
          title: trimmedTitle,
          ...(chapterDescription.trim()
            ? { description: chapterDescription.trim() }
            : {}),
          ...(chapterCoverUrl.trim() ? { coverImageUrl: chapterCoverUrl.trim() } : {}),
          learningObjectives: objectives,
          chapterOrder: chapters.length + 1,
        });
        toast.success(`Chapter "${trimmedTitle}" added.`);
      }

      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await loadCurriculum();
      await onChanged();
      setShowChapterForm(false);
      setEditingChapterId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save chapter.");
    } finally {
      setSavingChapter(false);
    }
  };

  const handleDeleteChapter = async (chapter: CourseChapterRecord) => {
    setBusyId(chapter.id);
    try {
      await liveCoordinatorApi.deleteChapter(chapter.id);
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await loadCurriculum();
      await onChanged();
      toast.success(`Deleted "${chapter.title}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete chapter.");
    } finally {
      setBusyId(null);
    }
  };

  const persistChapterOrder = async (nextOrdered: CourseChapterRecord[]) => {
    if (!cohort?.id) return;
    setChapters(nextOrdered.map((ch, idx) => ({ ...ch, chapterOrder: idx + 1 })));
    setReordering(true);
    try {
      await liveCoordinatorApi.reorderChapters(
        cohort.id,
        nextOrdered.map((ch) => ch.id)
      );
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await onChanged();
      toast.success("Chapter order saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not reorder chapters.");
      await loadCurriculum();
    } finally {
      setReordering(false);
    }
  };

  const moveChapter = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= chapters.length) return;
    const copy = [...chapters];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    void persistChapterOrder(copy);
  };

  const handleDropOnChapter = (targetId: string) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    const fromIdx = chapters.findIndex((c) => c.id === draggedId);
    const toIdx = chapters.findIndex((c) => c.id === targetId);
    setDraggedId(null);
    if (fromIdx === -1 || toIdx === -1) return;
    const copy = [...chapters];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    void persistChapterOrder(copy);
  };

  const lessonsByChapter = React.useCallback(
    (chapter: CourseChapterRecord) =>
      lessons
        .filter(
          (l) =>
            l.chapterId === chapter.id ||
            (!l.chapterId && l.moduleName === chapter.title)
        )
        .sort((a, b) => a.lessonOrder - b.lessonOrder),
    [lessons]
  );

  const openAddLessonModal = (chapter: CourseChapterRecord) => {
    setLessonTargetChapter({ id: chapter.id, title: chapter.title });
    setEditingLesson(null);
    setLessonInitialTab("details");
    setLessonModalOpen(true);
    setExpandedIds((prev) => ({ ...prev, [chapter.id]: true }));
  };

  const openEditLessonModal = (
    chapter: CourseChapterRecord | null,
    lesson: ManagedLessonRecord,
    initialTab: "details" | "video" | "content" | "resources" = "details"
  ) => {
    setLessonTargetChapter(
      chapter ? { id: chapter.id, title: chapter.title } : null
    );
    setEditingLesson(lesson);
    setLessonInitialTab(initialTab);
    setLessonModalOpen(true);
  };

  const handleDuplicateLesson = async (lesson: ManagedLessonRecord) => {
    setBusyId(lesson.id);
    try {
      await liveCoordinatorApi.duplicateMaterial(lesson.id);
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await loadCurriculum();
      await onChanged();
      toast.success(`Duplicated "${lesson.title}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not duplicate lesson.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveLesson = async (
    chapter: CourseChapterRecord,
    index: number,
    direction: -1 | 1
  ) => {
    if (!cohort?.id) return;
    const chLessons = lessonsByChapter(chapter);
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= chLessons.length) return;
    const copy = [...chLessons];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);

    setReordering(true);
    try {
      await liveCoordinatorApi.reorderMaterials(
        cohort.id,
        copy.map((l) => l.id),
        chapter.id
      );
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await loadCurriculum();
      await onChanged();
      toast.success("Lesson order saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not reorder lessons.");
    } finally {
      setReordering(false);
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    setBusyId(lessonId);
    try {
      await liveCoordinatorApi.deleteMaterial(lessonId);
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await loadCurriculum();
      await onChanged();
      toast.success("Lesson removed.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove lesson.");
    } finally {
      setBusyId(null);
    }
  };

  const unlinkedLessons = React.useMemo(() => {
    const chapterIds = new Set(chapters.map((c) => c.id));
    const chapterTitles = new Set(chapters.map((c) => c.title));
    return lessons.filter(
      (l) =>
        (!l.chapterId || !chapterIds.has(l.chapterId)) &&
        !chapterTitles.has(l.moduleName)
    );
  }, [chapters, lessons]);

  const nextOrderForTarget = React.useMemo(() => {
    if (!lessonTargetChapter) return lessons.length + 1;
    const ch = chapters.find((c) => c.id === lessonTargetChapter.id);
    if (!ch) return lessons.length + 1;
    return lessonsByChapter(ch).length + 1;
  }, [lessonTargetChapter, chapters, lessons, lessonsByChapter]);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl max-h-[92dvh] overflow-y-auto">
          <DialogHeader>
            <div className="flex flex-wrap items-center justify-between gap-3 pr-6">
              <div>
                <DialogTitle className="flex items-center gap-2 text-[#14265B] dark:text-slate-100">
                  <Layers className="h-5 w-5 text-[#EF863E]" />
                  Curriculum Builder — {cohort?.name ?? "Course"}
                </DialogTitle>
                <DialogDescription>
                  Build chapters and lessons, upload videos, preview, copy and reorder them.
                </DialogDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => openAssignmentBuilder(null, null, false)}
                  className="gap-1.5"
                >
                  <FileCheck2 className="h-4 w-4 text-[#EF863E]" />
                  Assignments
                </SecondaryButton>
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => openQuizBuilder(null, null, false)}
                  className="gap-1.5"
                >
                  <ClipboardCheck className="h-4 w-4 text-[#EF863E]" />
                  Quizzes
                </SecondaryButton>
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={openNewChapterForm}
                  className="gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  Add Chapter
                </PrimaryButton>
              </div>
            </div>
          </DialogHeader>

          {/* Summary Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Total Chapters
              </p>
              <p className="text-xl font-bold text-[#14265B] dark:text-slate-100">
                {chapters.length}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Total Sessions
              </p>
              <p className="text-xl font-bold text-[#14265B] dark:text-slate-100">
                {lessons.length}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Video Sessions
              </p>
              <p className="text-xl font-bold text-[#EF863E]">
                {lessons.filter((l) => l.type === "video").length}
              </p>
            </div>
          </div>

          {/* Sequential Progression Notice */}
          <div className="flex items-start gap-2.5 rounded-lg border border-[#14265B]/15 dark:border-slate-700 bg-[#14265B]/5 dark:bg-slate-800/60 px-3.5 py-2.5 text-xs text-[#14265B] dark:text-slate-200">
            <Lock className="h-4 w-4 text-[#EF863E] shrink-0 mt-0.5" />
            <p>
              <span className="font-semibold">Sequential Session Lock Active:</span>{" "}
              Add as many chapters and sessions as needed. Learners study session by session in the exact order below and cannot skip ahead until they complete the previous session.
            </p>
          </div>

          {/* Create / Edit Chapter Form */}
          {showChapterForm && (
            <form
              onSubmit={handleSaveChapter}
              className="rounded-xl border-2 border-[#14265B]/20 dark:border-[#EF863E]/30 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-4"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                  {editingChapterId ? "Edit Chapter / Module" : "New Chapter / Module"}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setShowChapterForm(false);
                    setEditingChapterId(null);
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <FormField id="chapter-title" label="Chapter Title" required>
                <Input
                  id="chapter-title"
                  value={chapterTitle}
                  onChange={(e) => setChapterTitle(e.target.value)}
                  placeholder="e.g. Chapter 1: Foundations of Ethical Leadership"
                  required
                />
              </FormField>

              <FormField id="chapter-description" label="Chapter Description">
                <Textarea
                  id="chapter-description"
                  rows={2}
                  value={chapterDescription}
                  onChange={(e) => setChapterDescription(e.target.value)}
                  placeholder="Summarize what learners will master in this chapter..."
                />
              </FormField>

              <FormField
                id="chapter-objectives"
                label="Chapter Learning Objectives (one per line)"
                hint="Displayed to learners inside the course curriculum"
              >
                <Textarea
                  id="chapter-objectives"
                  rows={3}
                  value={chapterObjectives}
                  onChange={(e) => setChapterObjectives(e.target.value)}
                  placeholder={
                    "Understand core principles of leadership\nComplete a personal reflection exercise"
                  }
                />
              </FormField>

              <CoverFlyerPicker
                id="chapter-cover"
                label="Chapter Cover Image (optional)"
                value={chapterCoverUrl}
                onChange={setChapterCoverUrl}
              />

              <div className="flex justify-end gap-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => {
                    setShowChapterForm(false);
                    setEditingChapterId(null);
                  }}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton
                  type="submit"
                  size="sm"
                  disabled={savingChapter}
                  className="gap-1.5"
                >
                  <Save className="h-4 w-4" />
                  {savingChapter
                    ? "Saving..."
                    : editingChapterId
                    ? "Save Chapter Changes"
                    : "Create Chapter"}
                </PrimaryButton>
              </div>
            </form>
          )}

          {/* Chapters List */}
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Skeleton key={idx} className="h-20 w-full rounded-xl" />
              ))}
            </div>
          ) : chapters.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-3">
              <BookOpen className="mx-auto h-9 w-9 text-slate-400" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                  No chapters created yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Start structuring this course by adding Chapter 1, then add video, text, PDF, slides, or practical lessons.
                </p>
              </div>
              <PrimaryButton
                type="button"
                size="sm"
                onClick={openNewChapterForm}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Add Chapter 1
              </PrimaryButton>
            </div>
          ) : (
            <div className="space-y-3">
              {chapters.map((chapter, idx) => {
                const isExpanded = Boolean(expandedIds[chapter.id]);
                const chLessons = lessonsByChapter(chapter);
                return (
                  <div
                    key={chapter.id}
                    draggable={!reordering}
                    onDragStart={() => setDraggedId(chapter.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropOnChapter(chapter.id)}
                    className={cn(
                      "rounded-xl border bg-white dark:bg-slate-900 transition-colors",
                      draggedId === chapter.id
                        ? "border-[#EF863E] opacity-70"
                        : "border-slate-200 dark:border-slate-700"
                    )}
                  >
                    {/* Chapter Header Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3.5">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className="cursor-grab text-slate-400 hover:text-[#14265B] dark:hover:text-slate-200"
                          title="Drag to reorder chapter"
                        >
                          <GripVertical className="h-4 w-4" />
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedIds((prev) => ({
                              ...prev,
                              [chapter.id]: !prev[chapter.id],
                            }))
                          }
                          className="flex items-center gap-2 min-w-0 text-left flex-1"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-slate-500 shrink-0" />
                          )}
                          <Badge
                            variant="outline"
                            className="shrink-0 bg-[#14265B] text-white border-[#14265B] text-[11px]"
                          >
                            #{idx + 1}
                          </Badge>
                          <span className="font-semibold text-sm text-[#14265B] dark:text-slate-100 truncate">
                            {chapter.title}
                          </span>
                          <Badge variant="outline" className="shrink-0 text-[11px]">
                            {chLessons.length}{" "}
                            {chLessons.length === 1 ? "session" : "sessions"}
                          </Badge>
                        </button>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={idx === 0 || reordering}
                          onClick={() => moveChapter(idx, -1)}
                          title="Move chapter up"
                          className="h-7 w-7 p-0"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={idx === chapters.length - 1 || reordering}
                          onClick={() => moveChapter(idx, 1)}
                          title="Move chapter down"
                          className="h-7 w-7 p-0"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditChapterForm(chapter)}
                          title="Edit chapter"
                          className="h-7 px-2 text-xs gap-1"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => openAddLessonModal(chapter)}
                          title="Add session inside chapter"
                          className="h-7 px-2 text-xs gap-1 text-[#C26227] hover:text-[#14265B]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Session
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busyId === chapter.id}
                          onClick={() => void handleDeleteChapter(chapter)}
                          title="Delete chapter"
                          className="h-7 w-7 p-0 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    {/* Expanded Chapter Content */}
                    {isExpanded && (
                      <div className="border-t border-slate-100 dark:border-slate-800 px-4 py-3 space-y-3">
                        {(chapter.description ||
                          chapter.coverImageUrl ||
                          chapter.learningObjectives.length > 0) && (
                          <div className="flex flex-col sm:flex-row gap-3 items-start">
                            {chapter.coverImageUrl && (
                              <img
                                src={chapter.coverImageUrl}
                                alt={chapter.title}
                                className="h-20 w-32 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            )}
                            <div className="space-y-1.5 flex-1">
                              {chapter.description && (
                                <p className="text-xs text-slate-600 dark:text-slate-300">
                                  {chapter.description}
                                </p>
                              )}
                              {chapter.learningObjectives.length > 0 && (
                                <ul className="space-y-1">
                                  {chapter.learningObjectives.map((obj, oIdx) => (
                                    <li
                                      key={oIdx}
                                      className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                      <span>{obj}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Sessions List inside Chapter */}
                        {chLessons.length === 0 ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 px-3 py-2.5">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              No sessions in this chapter yet. Add Session 1 to start this chapter.
                            </p>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openAddLessonModal(chapter)}
                              className="h-7 px-2.5 text-xs gap-1 border-[#EF863E] text-[#C26227] hover:bg-[#EF863E]/10"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Add Session 1
                            </Button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-100 dark:border-slate-800">
                              {chLessons.map((lesson, lIdx) => (
                                <div
                                  key={lesson.id}
                                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#14265B]/10 dark:bg-slate-800">
                                      <LessonTypeIcon type={lesson.type} />
                                    </span>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span className="shrink-0 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-[#14265B] dark:text-slate-200">
                                          Session {lIdx + 1}
                                        </span>
                                        <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                          {lesson.title}
                                        </p>
                                      {lesson.isLocked && (
                                        <Lock
                                          className="h-3 w-3 text-amber-600 shrink-0"
                                          aria-label="Locked"
                                        />
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                                      <span className="uppercase font-medium">
                                        {lesson.type}
                                      </span>
                                      {lesson.durationMinutes && (
                                        <span className="inline-flex items-center gap-0.5">
                                          <Clock className="h-3 w-3" />
                                          {lesson.durationMinutes} min
                                        </span>
                                      )}
                                      {lesson.videoTranscript && (
                                        <span className="text-emerald-700 dark:text-emerald-400">
                                          Transcript
                                        </span>
                                      )}
                                      {(lesson.resourceCount ?? 0) > 0 && (
                                        <span className="inline-flex items-center gap-0.5 text-[#14265B] dark:text-slate-300 font-medium">
                                          <Paperclip className="h-3 w-3 text-[#EF863E]" />
                                          {lesson.resourceCount}{" "}
                                          {lesson.resourceCount === 1 ? "file" : "files"}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    disabled={lIdx === 0 || reordering}
                                    onClick={() => void handleMoveLesson(chapter, lIdx, -1)}
                                    title="Move lesson up"
                                    className="h-7 w-7 p-0"
                                  >
                                    <ArrowUp className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    disabled={lIdx === chLessons.length - 1 || reordering}
                                    onClick={() => void handleMoveLesson(chapter, lIdx, 1)}
                                    title="Move lesson down"
                                    className="h-7 w-7 p-0"
                                  >
                                    <ArrowDown className="h-3 w-3" />
                                  </Button>
                                  {lesson.url && (
                                    <a
                                      href={lesson.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-[#14265B] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                                    >
                                      {lesson.type === "video" ? (
                                        <PlayCircle className="h-3 w-3 text-[#EF863E]" />
                                      ) : (
                                        <ExternalLink className="h-3 w-3" />
                                      )}
                                      Open
                                    </a>
                                  )}
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      openQuizBuilder(chapter.id, lesson.id, true)
                                    }
                                    title="Add quiz for this session"
                                    className="h-7 px-2 text-[11px] gap-1 text-[#14265B] dark:text-slate-200"
                                  >
                                    <ClipboardCheck className="h-3.5 w-3.5 text-[#EF863E]" />
                                    Quiz
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      openAssignmentBuilder(chapter.id, lesson.id, true)
                                    }
                                    title="Add assignment for this session"
                                    className="h-7 px-2 text-[11px] gap-1 text-[#14265B] dark:text-slate-200"
                                  >
                                    <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                                    Assign
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      openEditLessonModal(chapter, lesson, "resources")
                                    }
                                    title="Attach downloadable files"
                                    className="h-7 px-2 text-[11px] gap-1 text-[#14265B] dark:text-slate-200"
                                  >
                                    <Paperclip className="h-3.5 w-3.5 text-[#EF863E]" />
                                    Files
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => openEditLessonModal(chapter, lesson)}
                                    title="Edit lesson"
                                    className="h-7 w-7 p-0"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    disabled={busyId === lesson.id}
                                    onClick={() => void handleDuplicateLesson(lesson)}
                                    title="Duplicate lesson"
                                    className="h-7 w-7 p-0"
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    disabled={busyId === lesson.id}
                                    onClick={() => void handleDeleteLesson(lesson.id)}
                                    title="Delete lesson"
                                    className="h-7 w-7 p-0 text-red-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                            </div>
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openQuizBuilder(chapter.id, null, true)}
                                className="h-7 px-2.5 text-xs gap-1"
                              >
                                <ClipboardCheck className="h-3.5 w-3.5 text-[#EF863E]" />
                                Add Chapter Quiz
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  openAssignmentBuilder(chapter.id, null, true)
                                }
                                className="h-7 px-2.5 text-xs gap-1"
                              >
                                <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                                Add Chapter Assignment
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openAddLessonModal(chapter)}
                                className="h-7 px-2.5 text-xs gap-1 border-[#EF863E]/60 text-[#C26227] hover:bg-[#EF863E]/10 dark:text-orange-300"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Add Session {chLessons.length + 1}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Legacy / Unassigned Lessons */}
          {unlinkedLessons.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 p-3 space-y-2">
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                Existing Lessons Not Yet Assigned to a Chapter ({unlinkedLessons.length})
              </p>
              <div className="space-y-1.5">
                {unlinkedLessons.map((lesson) => (
                  <div
                    key={lesson.id}
                    className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <span className="truncate">
                      {lesson.moduleName} — {lesson.title}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditLessonModal(null, lesson)}
                        className="h-6 w-6 p-0"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busyId === lesson.id}
                        onClick={() => void handleDeleteLesson(lesson.id)}
                        className="h-6 w-6 p-0 text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <DialogFooter>
            <SecondaryButton type="button" onClick={() => onOpenChange(false)}>
              Done
            </SecondaryButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Phase 3 & 4: Full Lesson & Video Editor Modal */}
      {cohort && (
        <LessonEditorModal
          open={lessonModalOpen}
          onOpenChange={setLessonModalOpen}
          cohortId={cohort.id}
          chapter={lessonTargetChapter}
          editingLesson={editingLesson}
          initialTab={lessonInitialTab}
          nextLessonOrder={nextOrderForTarget}
          onAddQuiz={(cId, lId) => {
            setLessonModalOpen(false);
            openQuizBuilder(cId, lId, true);
          }}
          onAddAssignment={(cId, lId) => {
            setLessonModalOpen(false);
            openAssignmentBuilder(cId, lId, true);
          }}
          onSaved={async () => {
            await loadCurriculum();
            await onChanged();
          }}
        />
      )}

      {/* Phase 5: Quiz & Examination Builder Modal */}
      {cohort && (
        <QuizBuilderModal
          open={quizModalOpen}
          onOpenChange={setQuizModalOpen}
          cohort={cohort}
          chapters={chapters.map((c) => ({ id: c.id, title: c.title }))}
          lessons={lessons.map((l) => ({
            id: l.id,
            chapterId: l.chapterId,
            title: l.title,
          }))}
          defaultChapterId={quizTargetContext.chapterId}
          defaultLessonId={quizTargetContext.lessonId}
          autoOpenCreate={quizTargetContext.autoCreate}
          onChanged={onChanged}
        />
      )}

      {/* Phase 6: Assignment Builder & Assessor Grading Modal */}
      {cohort && (
        <AssignmentBuilderModal
          open={assignmentModalOpen}
          onOpenChange={setAssignmentModalOpen}
          cohort={cohort}
          chapters={chapters.map((c) => ({ id: c.id, title: c.title }))}
          lessons={lessons.map((l) => ({
            id: l.id,
            chapterId: l.chapterId,
            title: l.title,
          }))}
          defaultChapterId={assignmentTargetContext.chapterId}
          defaultLessonId={assignmentTargetContext.lessonId}
          autoOpenCreate={assignmentTargetContext.autoCreate}
          onChanged={onChanged}
        />
      )}
    </>
  );
}
