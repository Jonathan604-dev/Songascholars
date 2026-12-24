"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Code2,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Lock,
  Paperclip,
  PlayCircle,
  Save,
  StickyNote,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  StudentQuizDialog,
  quizActionLabel,
  quizUnavailableLabel,
} from "@/features/student/StudentQuizDialog";
import {
  useStudentWorkspace,
  type StudentAssignmentItem,
  type StudentLessonResource,
  type StudentMaterialItem,
  type StudentQuizItem,
} from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { formatDate } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";

function resolveMediaPlayer(url: string | null): {
  kind: "iframe" | "video" | "link" | "none";
  src: string;
} {
  if (!url) return { kind: "none", src: "" };
  const trimmed = url.trim();
  if (!trimmed) return { kind: "none", src: "" };
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host.includes("youtube.com")) {
      const vid = parsed.searchParams.get("v");
      if (vid) return { kind: "iframe", src: `https://www.youtube.com/embed/${vid}` };
      if (parsed.pathname.startsWith("/embed/")) {
        return { kind: "iframe", src: trimmed };
      }
    }
    if (host === "youtu.be") {
      const vid = parsed.pathname.replace(/^\/+/, "");
      if (vid) return { kind: "iframe", src: `https://www.youtube.com/embed/${vid}` };
    }
    if (host.includes("vimeo.com")) {
      const id = parsed.pathname.split("/").filter(Boolean).pop();
      if (id && /^\d+$/.test(id)) {
        return { kind: "iframe", src: `https://player.vimeo.com/video/${id}` };
      }
    }
    if (
      /\.(mp4|webm|ogv|ogg)(\?.*)?$/i.test(parsed.pathname) ||
      trimmed.includes("/public_media/")
    ) {
      return { kind: "video", src: trimmed };
    }
    return { kind: "link", src: trimmed };
  } catch {
    return { kind: "none", src: "" };
  }
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "External";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function CourseClassroomPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const cohortId = String(params?.cohortId ?? "");
  const requestedLessonId = searchParams?.get("lesson") ?? null;

  const { data, loading, reload } = useStudentWorkspace();

  const [selectedLessonId, setSelectedLessonId] = React.useState<string | null>(null);
  const [expandedChapters, setExpandedChapters] = React.useState<Record<string, boolean>>({});
  const [rightTab, setRightTab] = React.useState<"notes" | "files" | "tasks">("notes");
  const [showTranscript, setShowTranscript] = React.useState(false);

  // Completion & Bookmark states
  const [completingId, setCompletingId] = React.useState<string | null>(null);
  const [bookmarkingId, setBookmarkingId] = React.useState<string | null>(null);

  // Personal Notes auto-save state
  const [noteDraft, setNoteDraft] = React.useState("");
  const [noteStatus, setNoteStatus] = React.useState<"idle" | "saving" | "saved">("idle");

  // Quiz Modal state
  const [activeQuiz, setActiveQuiz] = React.useState<StudentQuizItem | null>(null);
  const [quizDialogMode, setQuizDialogMode] = React.useState<"take" | "review">("take");

  // Assignment Submission Modal state
  const [submitTarget, setSubmitTarget] = React.useState<StudentAssignmentItem | null>(null);
  const [submissionText, setSubmissionText] = React.useState("");
  const [submittingAssignment, setSubmittingAssignment] = React.useState(false);

  const course = React.useMemo(
    () => (data?.enrolledCourses ?? []).find((c) => c.cohortId === cohortId) ?? null,
    [data?.enrolledCourses, cohortId]
  );

  const cohortChapters = React.useMemo(
    () =>
      (data?.chapters ?? [])
        .filter((c) => c.cohortId === cohortId)
        .sort((a, b) => a.chapterOrder - b.chapterOrder),
    [data?.chapters, cohortId]
  );

  const cohortLessons = React.useMemo(
    () =>
      (data?.materials ?? [])
        .filter((m) => m.cohortId === cohortId)
        .sort((a, b) => a.lessonOrder - b.lessonOrder),
    [data?.materials, cohortId]
  );

  const cohortQuizzes = React.useMemo(
    () => (data?.quizzes ?? []).filter((q) => q.cohortId === cohortId),
    [data?.quizzes, cohortId]
  );

  const cohortAssignments = React.useMemo(
    () => (data?.assignments ?? []).filter((a) => a.cohortId === cohortId),
    [data?.assignments, cohortId]
  );

  const cohortSessions = React.useMemo(
    () => (data?.sessions ?? []).filter((s) => s.cohortId === cohortId),
    [data?.sessions, cohortId]
  );

  // Build ordered chapter groups (official chapters first, then any legacy moduleName groups)
  const chapterGroups = React.useMemo(() => {
    const groups: Array<{
      key: string;
      title: string;
      lessons: StudentMaterialItem[];
    }> = [];
    const assignedIds = new Set<string>();

    for (const ch of cohortChapters) {
      const chLessons = cohortLessons.filter(
        (l) => l.chapterId === ch.id || (!l.chapterId && l.moduleName === ch.title)
      );
      chLessons.forEach((l) => assignedIds.add(l.id));
      groups.push({ key: ch.id, title: ch.title, lessons: chLessons });
    }

    const legacyMap = new Map<string, StudentMaterialItem[]>();
    for (const l of cohortLessons) {
      if (assignedIds.has(l.id)) continue;
      const key = l.moduleName || "Course Lessons";
      const list = legacyMap.get(key) ?? [];
      list.push(l);
      legacyMap.set(key, list);
    }
    for (const [title, items] of legacyMap.entries()) {
      groups.push({ key: `legacy-${title}`, title, lessons: items });
    }
    return groups;
  }, [cohortChapters, cohortLessons]);

  const orderedFlatLessons = React.useMemo(
    () => chapterGroups.flatMap((g) => g.lessons),
    [chapterGroups]
  );

  const isLessonLockedForLearner = React.useCallback(
    (lesson: StudentMaterialItem, flatIdx: number) => {
      if (flatIdx <= 0 || lesson.completed) return false;
      for (let i = 0; i < flatIdx; i += 1) {
        const prev = orderedFlatLessons[i];
        if (prev && !prev.completed) return true;
      }
      return false;
    },
    [orderedFlatLessons]
  );

  // Initialize selected lesson (respecting ?lesson= only if unlocked, else first incomplete session)
  React.useEffect(() => {
    if (orderedFlatLessons.length === 0) return;
    if (selectedLessonId) {
      const selIdx = orderedFlatLessons.findIndex((l) => l.id === selectedLessonId);
      const sel = selIdx >= 0 ? orderedFlatLessons[selIdx] : null;
      if (sel && !isLessonLockedForLearner(sel, selIdx)) {
        return;
      }
    }
    if (requestedLessonId) {
      const reqIdx = orderedFlatLessons.findIndex((l) => l.id === requestedLessonId);
      const reqLesson = reqIdx >= 0 ? orderedFlatLessons[reqIdx] : null;
      if (reqLesson && !isLessonLockedForLearner(reqLesson, reqIdx)) {
        setSelectedLessonId(reqLesson.id);
        return;
      }
    }
    const firstIncomplete = orderedFlatLessons.find((l) => !l.completed);
    setSelectedLessonId((firstIncomplete ?? orderedFlatLessons[0]).id);
  }, [orderedFlatLessons, requestedLessonId, selectedLessonId, isLessonLockedForLearner]);

  // Expand all chapters by default
  React.useEffect(() => {
    if (chapterGroups.length === 0) return;
    setExpandedChapters((prev) => {
      const next = { ...prev };
      for (const g of chapterGroups) {
        if (next[g.key] === undefined) next[g.key] = true;
      }
      return next;
    });
  }, [chapterGroups]);

  const activeLessonIndex = orderedFlatLessons.findIndex(
    (l) => l.id === selectedLessonId
  );
  const activeLesson =
    activeLessonIndex >= 0 ? orderedFlatLessons[activeLessonIndex] : null;
  const prevLesson =
    activeLessonIndex > 0 ? orderedFlatLessons[activeLessonIndex - 1] : null;
  const nextLesson =
    activeLessonIndex >= 0 && activeLessonIndex < orderedFlatLessons.length - 1
      ? orderedFlatLessons[activeLessonIndex + 1]
      : null;

  // Sync personal note draft when active lesson changes
  React.useEffect(() => {
    setNoteDraft(activeLesson?.personalNote ?? "");
    setNoteStatus("idle");
    setShowTranscript(false);
  }, [activeLesson?.id, activeLesson?.personalNote]);

  // Auto-save personal note to Neon PostgreSQL (debounced 900ms)
  React.useEffect(() => {
    if (!activeLesson) return;
    if (noteDraft === (activeLesson.personalNote ?? "")) return;
    setNoteStatus("saving");
    const timer = window.setTimeout(async () => {
      try {
        await liveLearningApi.saveLessonNote(activeLesson.id, noteDraft);
        setNoteStatus("saved");
      } catch {
        setNoteStatus("idle");
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [noteDraft, activeLesson]);

  const handleSaveNoteNow = async () => {
    if (!activeLesson) return;
    setNoteStatus("saving");
    try {
      await liveLearningApi.saveLessonNote(activeLesson.id, noteDraft);
      setNoteStatus("saved");
      await reload(true);
      toast.success("Personal note saved.");
    } catch (err) {
      setNoteStatus("idle");
      toast.error(err instanceof Error ? err.message : "Could not save note.");
    }
  };

  const handleMarkComplete = async (lesson: StudentMaterialItem) => {
    setCompletingId(lesson.id);
    try {
      const res = await liveLearningApi.completeMaterial(lesson.id);
      await reload(true);
      const currentIdx = orderedFlatLessons.findIndex((l) => l.id === lesson.id);
      const upcoming =
        currentIdx >= 0 && currentIdx < orderedFlatLessons.length - 1
          ? orderedFlatLessons[currentIdx + 1]
          : null;
      if (upcoming) {
        toast.success(
          `Lesson completed (${res.progressPercent}%). Click Continue to open "${upcoming.title}".`
        );
      } else {
        toast.success(
          `Lesson completed! Course progress is now ${res.progressPercent}%.`
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not mark session complete."
      );
    } finally {
      setCompletingId(null);
    }
  };

  const nextIncompleteLesson = React.useMemo(
    () => orderedFlatLessons.find((l) => !l.completed) ?? orderedFlatLessons[0] ?? null,
    [orderedFlatLessons]
  );

  const getModuleStatus = React.useCallback(
    (lessons: StudentMaterialItem[]): "Completed" | "In Progress" | "Locked" => {
      if (lessons.length === 0) return "Locked";
      const completedCount = lessons.filter((l) => l.completed).length;
      if (completedCount === lessons.length) return "Completed";
      const hasUnlocked = lessons.some((lesson) => {
        const flatIdx = orderedFlatLessons.findIndex((x) => x.id === lesson.id);
        return !isLessonLockedForLearner(lesson, flatIdx);
      });
      return hasUnlocked ? "In Progress" : "Locked";
    },
    [orderedFlatLessons, isLessonLockedForLearner]
  );

  const handleToggleBookmark = async (lesson: StudentMaterialItem) => {
    setBookmarkingId(lesson.id);
    try {
      const res = await liveLearningApi.toggleLessonBookmark(lesson.id);
      await reload(true);
      toast.success(
        res.bookmarked ? "Lesson bookmarked." : "Bookmark removed."
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update bookmark."
      );
    } finally {
      setBookmarkingId(null);
    }
  };

  const handleOpenResource = async (res: StudentLessonResource) => {
    if (res.url) {
      window.open(res.url, "_blank", "noopener,noreferrer");
      return;
    }
    if (res.documentId) {
      try {
        const dl = await liveLearningApi.getDocumentDownloadUrl(res.documentId);
        window.open(dl.downloadUrl, "_blank", "noopener,noreferrer");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not download file."
        );
      }
    }
  };

  const handleSubmitAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitTarget || !submissionText.trim()) {
      toast.error("Please enter your assignment response.");
      return;
    }
    setSubmittingAssignment(true);
    try {
      await liveLearningApi.submitAssignment(
        submitTarget.id,
        submissionText.trim()
      );
      await reload(true);
      toast.success("Assignment submitted successfully.");
      setSubmitTarget(null);
      setSubmissionText("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not submit assignment."
      );
    } finally {
      setSubmittingAssignment(false);
    }
  };

  const bookmarkedLessons = React.useMemo(
    () => orderedFlatLessons.filter((l) => l.bookmarked),
    [orderedFlatLessons]
  );

  const player = resolveMediaPlayer(activeLesson?.url ?? null);

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell
        role="applicant"
        pageTitle={course?.cohortName ?? "Learning Classroom"}
      >
        {loading && !data ? (
          <div className="space-y-4">
            <Skeleton className="h-16 w-full rounded-xl" />
            <div className="grid gap-4 lg:grid-cols-12">
              <Skeleton className="h-[520px] lg:col-span-3 rounded-xl" />
              <Skeleton className="h-[520px] lg:col-span-6 rounded-xl" />
              <Skeleton className="h-[520px] lg:col-span-3 rounded-xl" />
            </div>
          </div>
        ) : !course ? (
          <Card>
            <CardContent className="py-14 text-center space-y-3">
              <BookOpen className="mx-auto h-10 w-10 text-slate-400" />
              <p className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                Course classroom not found
              </p>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                You must be enrolled in this course to access its classroom.
              </p>
              <PrimaryButton size="sm" asChild>
                <Link href="/applicant/my-courses">Back to My Courses</Link>
              </PrimaryButton>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {/* Classroom Course Progress & Contents Overview */}
            <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="bg-[#14265B] text-white p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href="/applicant/my-courses"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1 text-xs font-semibold text-white hover:bg-white/25"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Exit Classroom</span>
                      </Link>
                      <span className="text-xs font-medium text-slate-200">
                        {course.programName}
                        {course.activityName ? ` · ${course.activityName}` : ""}
                      </span>
                    </div>
                    <h2 className="font-serif text-lg sm:text-xl font-bold truncate pt-1">
                      {course.cohortName}
                    </h2>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-xs text-slate-200">
                      {course.completedLessons}/{course.totalLessons} lessons completed
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-200">Course progress</span>
                    <span className="font-bold text-[#EF863E]">
                      {course.progressPercent}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#EF863E] transition-all duration-300"
                      style={{
                        width: `${Math.min(100, course.progressPercent)}%`,
                      }}
                    />
                  </div>
                </div>

                {nextIncompleteLesson && (
                  <button
                    type="button"
                    onClick={() => {
                      const flatIdx = orderedFlatLessons.findIndex(
                        (x) => x.id === nextIncompleteLesson.id
                      );
                      if (isLessonLockedForLearner(nextIncompleteLesson, flatIdx)) {
                        toast.info("Complete the previous lesson first to unlock this lesson.");
                        return;
                      }
                      setSelectedLessonId(nextIncompleteLesson.id);
                    }}
                    className="w-full rounded-full bg-white text-[#14265B] hover:bg-slate-100 py-2.5 px-4 text-sm font-bold transition-colors flex items-center justify-center gap-2"
                  >
                    <PlayCircle className="h-4 w-4 text-[#EF863E]" />
                    <span>
                      {course.progressPercent >= 100
                        ? "Review Course Lessons"
                        : "Continue Learning"}
                    </span>
                  </button>
                )}
              </div>

              {chapterGroups.length > 0 && (
                <div className="p-4 border-t border-[#E5E7EB] dark:border-slate-800 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-200">
                    Course contents
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {chapterGroups.map((group, idx) => {
                      const modStatus = getModuleStatus(group.lessons);
                      const hasModulePrefix = /^module\s+\d+/i.test(group.title);
                      const label = hasModulePrefix
                        ? group.title
                        : `Module ${idx + 1}: ${group.title}`;
                      return (
                        <button
                          key={group.key}
                          type="button"
                          onClick={() => {
                            if (modStatus === "Locked") {
                              toast.info(
                                "Complete all lessons in the previous module first to unlock this module."
                              );
                              return;
                            }
                            setExpandedChapters((prev) => ({
                              ...prev,
                              [group.key]: true,
                            }));
                            const firstUnlocked = group.lessons.find((l) => {
                              const flatIdx = orderedFlatLessons.findIndex(
                                (x) => x.id === l.id
                              );
                              return !l.completed && !isLessonLockedForLearner(l, flatIdx);
                            });
                            if (firstUnlocked) {
                              setSelectedLessonId(firstUnlocked.id);
                            } else if (group.lessons[0]) {
                              setSelectedLessonId(group.lessons[0].id);
                            }
                          }}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                            modStatus === "Locked"
                              ? "border-slate-200 bg-slate-50/70 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40"
                              : "border-[#E5E7EB] bg-white hover:bg-slate-50 text-[#14265B] dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-100"
                          )}
                        >
                          <span className="truncate font-semibold">{label}</span>
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold",
                              modStatus === "Completed"
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : modStatus === "In Progress"
                                ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                                : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                            )}
                          >
                            {modStatus}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* 3-Column Interactive Classroom Workspace */}
            <div className="grid gap-4 lg:grid-cols-12 items-start">
              {/* LEFT COLUMN: Course Curriculum Navigation */}
              <Card className="lg:col-span-3 border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <CardHeader className="border-b border-[#E5E7EB] dark:border-slate-800 py-3 px-4">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                    Course Curriculum
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-2 max-h-[300px] lg:max-h-[680px] overflow-y-auto space-y-2">
                  {chapterGroups.length === 0 ? (
                    <p className="p-4 text-center text-xs text-slate-500">
                      Lessons will appear here once published by your instructor.
                    </p>
                  ) : (
                    chapterGroups.map((group) => {
                      const open = Boolean(expandedChapters[group.key]);
                      const doneCount = group.lessons.filter((l) => l.completed).length;
                      return (
                        <div
                          key={group.key}
                          className="rounded-lg border border-slate-100 dark:border-slate-800 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedChapters((prev) => ({
                                ...prev,
                                [group.key]: !prev[group.key],
                              }))
                            }
                            className="w-full flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-left text-xs font-bold text-[#14265B] dark:text-slate-100"
                          >
                            <span className="truncate">{group.title}</span>
                            <span className="flex items-center gap-1 shrink-0 text-[10px] font-semibold text-slate-500">
                              {doneCount}/{group.lessons.length}
                              {open ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </span>
                          </button>

                          {open && (
                            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                              {group.lessons.map((lesson) => {
                                const flatIdx = orderedFlatLessons.findIndex(
                                  (x) => x.id === lesson.id
                                );
                                const locked = isLessonLockedForLearner(
                                  lesson,
                                  flatIdx
                                );
                                const isActive = activeLesson?.id === lesson.id;
                                return (
                                  <li key={lesson.id}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (locked) {
                                          const blocking = orderedFlatLessons.find(
                                            (x, idx) => idx < flatIdx && !x.completed
                                          );
                                          toast.info(
                                            blocking
                                              ? `Complete "${blocking.title}" first to unlock this session.`
                                              : "Complete the previous session first to unlock this session."
                                          );
                                          return;
                                        }
                                        setSelectedLessonId(lesson.id);
                                      }}
                                      className={cn(
                                        "w-full flex items-start gap-2 px-3 py-2.5 text-left text-xs transition-colors",
                                        isActive
                                          ? "bg-[#EF863E] text-white font-semibold"
                                          : locked
                                          ? "opacity-55 cursor-not-allowed text-slate-400"
                                          : "hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                                      )}
                                    >
                                      {locked ? (
                                        <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                      ) : lesson.completed ? (
                                        <CheckCircle2
                                          className={cn(
                                            "h-3.5 w-3.5 shrink-0 mt-0.5",
                                            isActive
                                              ? "text-white"
                                              : "text-emerald-600"
                                          )}
                                        />
                                      ) : lesson.type === "video" ? (
                                        <PlayCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                      ) : (
                                        <FileText className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                      )}
                                      <div className="min-w-0 flex-1">
                                        <p className="line-clamp-2 leading-snug">
                                          <span className="font-semibold">
                                            Session {flatIdx + 1}:
                                          </span>{" "}
                                          {lesson.title}
                                        </p>
                                        <div
                                          className={cn(
                                            "flex items-center gap-2 text-[10px] mt-0.5",
                                            isActive
                                              ? "text-white/85"
                                              : "text-slate-400"
                                          )}
                                        >
                                          {lesson.durationMinutes && (
                                            <span>{lesson.durationMinutes} min</span>
                                          )}
                                          {locked && <span>Locked</span>}
                                        </div>
                                      </div>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      );
                    })
                  )}

                  {/* Quick Summary Badges for Quizzes & Assignments */}
                  {(cohortQuizzes.length > 0 || cohortAssignments.length > 0) && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 px-1 space-y-1.5">
                      {cohortQuizzes.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setRightTab("tasks")}
                          className="w-full flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs font-medium text-[#14265B] dark:text-slate-200 hover:bg-slate-100"
                        >
                          <span className="flex items-center gap-1.5">
                            <ClipboardCheck className="h-3.5 w-3.5 text-[#EF863E]" />
                            Course Quizzes
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {cohortQuizzes.length}
                          </Badge>
                        </button>
                      )}
                      {cohortAssignments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setRightTab("tasks")}
                          className="w-full flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs font-medium text-[#14265B] dark:text-slate-200 hover:bg-slate-100"
                        >
                          <span className="flex items-center gap-1.5">
                            <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                            Assignments
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {cohortAssignments.length}
                          </Badge>
                        </button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* CENTER COLUMN: Main Learning Stage */}
              <Card className="lg:col-span-6 border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900">
                {!activeLesson ? (
                  <CardContent className="py-16 text-center space-y-2">
                    <BookOpen className="mx-auto h-10 w-10 text-slate-400" />
                    <p className="font-semibold text-sm text-[#14265B] dark:text-slate-100">
                      Select a lesson from the curriculum to begin learning
                    </p>
                  </CardContent>
                ) : (
                  <CardContent className="p-5 space-y-5">
                    {/* Lesson Title & Meta */}
                    <div className="space-y-1.5 border-b border-slate-100 dark:border-slate-800 pb-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="orange" className="text-[10px] uppercase">
                            {activeLesson.type}
                          </Badge>
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {activeLesson.moduleName}
                          </span>
                          {activeLesson.durationMinutes && (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                              <Clock className="h-3.5 w-3.5" />
                              {activeLesson.durationMinutes} min
                            </span>
                          )}
                        </div>
                        {activeLesson.completed && (
                          <Badge className="bg-emerald-700 text-white gap-1 text-[11px]">
                            <CheckCircle2 className="h-3 w-3" />
                            Completed
                          </Badge>
                        )}
                      </div>
                      <h3 className="font-serif text-xl font-bold text-[#14265B] dark:text-slate-100">
                        {activeLesson.title}
                      </h3>
                      {activeLesson.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {activeLesson.description}
                        </p>
                      )}
                    </div>

                    {/* Video / Media Stage */}
                    {player.kind === "iframe" && (
                      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-black aspect-video">
                        <iframe
                          src={player.src}
                          title={activeLesson.title}
                          className="h-full w-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                    )}

                    {player.kind === "video" && (
                      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-black aspect-video">
                        <video
                          key={player.src}
                          src={player.src}
                          poster={activeLesson.videoThumbnailUrl ?? undefined}
                          controls
                          className="h-full w-full"
                        >
                          {activeLesson.videoCaptionsUrl && (
                            <track
                              kind="captions"
                              src={activeLesson.videoCaptionsUrl}
                              srcLang="en"
                              label="English"
                            />
                          )}
                        </video>
                      </div>
                    )}

                    {player.kind === "link" && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <FileText className="h-5 w-5 text-[#EF863E]" />
                          <div>
                            <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100">
                              Lesson Resource Link
                            </p>
                            <p className="text-[11px] text-slate-500 truncate max-w-sm">
                              {player.src}
                            </p>
                          </div>
                        </div>
                        <PrimaryButton size="sm" asChild>
                          <a
                            href={player.src}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="gap-1.5"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Open Resource</span>
                          </a>
                        </PrimaryButton>
                      </div>
                    )}

                    {/* Session Visual / Image (for reading, mixed, or practical sessions) */}
                    {activeLesson.videoThumbnailUrl && player.kind !== "video" && (
                      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                        <img
                          src={activeLesson.videoThumbnailUrl}
                          alt={activeLesson.title}
                          className="max-h-80 w-full object-contain"
                        />
                      </div>
                    )}

                    {/* Learning Objectives */}
                    {activeLesson.learningObjectives &&
                      activeLesson.learningObjectives.length > 0 && (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                          <p className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                            Learning Objectives
                          </p>
                          <ul className="space-y-1.5">
                            {activeLesson.learningObjectives.map((obj, idx) => (
                              <li
                                key={idx}
                                className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                <span>{obj}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                    {/* Written Reading Notes */}
                    {activeLesson.contentMarkdown && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100 flex items-center gap-1.5">
                          <BookOpen className="h-4 w-4 text-[#EF863E]" />
                          Lesson Notes &amp; Reading
                        </p>
                        <div className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                          {activeLesson.contentMarkdown}
                        </div>
                      </div>
                    )}

                    {/* Practical Exercise Instructions */}
                    {activeLesson.practicalInstructions && (
                      <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                          <Code2 className="h-4 w-4" />
                          Practical Exercise
                        </p>
                        <div className="text-xs leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                          {activeLesson.practicalInstructions}
                        </div>
                      </div>
                    )}

                    {/* Collapsible Video Transcript */}
                    {activeLesson.videoTranscript && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setShowTranscript((v) => !v)}
                          className="w-full flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-[#14265B] dark:text-slate-100"
                        >
                          <span className="flex items-center gap-1.5">
                            <Video className="h-3.5 w-3.5 text-[#EF863E]" />
                            Video Transcript
                          </span>
                          {showTranscript ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </button>
                        {showTranscript && (
                          <div className="p-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                            {activeLesson.videoTranscript}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Lesson Controls Footer */}
                    {activeLesson.completed && nextLesson && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>
                            Lesson completed! Click Continue to proceed to{" "}
                            <strong className="underline">{nextLesson.title}</strong>.
                          </span>
                        </div>
                        <PrimaryButton
                          type="button"
                          size="sm"
                          onClick={() => setSelectedLessonId(nextLesson.id)}
                          className="gap-1.5 shrink-0"
                        >
                          <span>Continue</span>
                          <ArrowRight className="h-4 w-4" />
                        </PrimaryButton>
                      </div>
                    )}

                    <div className="border-t border-slate-200 dark:border-slate-800 pt-4 flex flex-wrap items-center justify-between gap-2">
                      <SecondaryButton
                        type="button"
                        size="sm"
                        disabled={!prevLesson}
                        onClick={() =>
                          prevLesson && setSelectedLessonId(prevLesson.id)
                        }
                        className="gap-1"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Previous
                      </SecondaryButton>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={bookmarkingId === activeLesson.id}
                          onClick={() => void handleToggleBookmark(activeLesson)}
                          className="gap-1.5 text-xs"
                        >
                          {activeLesson.bookmarked ? (
                            <BookmarkCheck className="h-4 w-4 text-[#EF863E]" />
                          ) : (
                            <Bookmark className="h-4 w-4" />
                          )}
                          {activeLesson.bookmarked ? "Saved" : "Save Lesson"}
                        </Button>

                        {!activeLesson.completed && (
                          <PrimaryButton
                            type="button"
                            size="sm"
                            disabled={completingId === activeLesson.id}
                            onClick={() => void handleMarkComplete(activeLesson)}
                            className="gap-1.5"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            {completingId === activeLesson.id
                              ? "Saving..."
                              : "Mark as Completed"}
                          </PrimaryButton>
                        )}
                      </div>

                      {activeLesson.completed && nextLesson ? (
                        <PrimaryButton
                          type="button"
                          size="sm"
                          onClick={() => setSelectedLessonId(nextLesson.id)}
                          className="gap-1.5"
                        >
                          <span>Continue</span>
                          <ArrowRight className="h-4 w-4" />
                        </PrimaryButton>
                      ) : (
                        <SecondaryButton
                          type="button"
                          size="sm"
                          disabled={!nextLesson || !activeLesson.completed}
                          title={
                            nextLesson && !activeLesson.completed
                              ? "Finish this lesson first to unlock the next lesson"
                              : undefined
                          }
                          onClick={() => {
                            if (!nextLesson) return;
                            if (!activeLesson.completed) {
                              toast.info(
                                "Please complete the current lesson first to unlock the next lesson."
                              );
                              return;
                            }
                            setSelectedLessonId(nextLesson.id);
                          }}
                          className="gap-1"
                        >
                          {nextLesson && !activeLesson.completed ? (
                            <Lock className="h-3.5 w-3.5" />
                          ) : null}
                          {nextLesson && !activeLesson.completed ? "Locked" : "Continue"}
                          <ChevronRight className="h-4 w-4" />
                        </SecondaryButton>
                      )}
                    </div>
                  </CardContent>
                )}
              </Card>

              {/* RIGHT COLUMN: Notes, Downloadable Files & Course Tasks */}
              <Card className="lg:col-span-3 border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="grid grid-cols-3 border-b border-[#E5E7EB] dark:border-slate-800 text-xs font-semibold">
                  {(
                    [
                      { id: "notes", label: "Notes", icon: StickyNote },
                      { id: "files", label: "Files", icon: Paperclip },
                      { id: "tasks", label: "Tasks", icon: ClipboardCheck },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    const active = rightTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setRightTab(t.id)}
                        className={cn(
                          "flex items-center justify-center gap-1 py-2.5 transition-colors",
                          active
                            ? "bg-[#14265B] text-white"
                            : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                <CardContent className="p-4 space-y-4 max-h-[640px] overflow-y-auto">
                  {/* TAB: PERSONAL NOTES (auto-saved to Neon) */}
                  {rightTab === "notes" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-[#14265B] dark:text-slate-100">
                          Personal Lesson Notes
                        </p>
                        <span className="text-[11px] text-slate-500">
                          {noteStatus === "saving"
                            ? "Saving..."
                            : noteStatus === "saved"
                            ? "Saved"
                            : "Auto-saves"}
                        </span>
                      </div>
                      <Textarea
                        rows={10}
                        disabled={!activeLesson}
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Write your key takeaways, questions, or reflections for this lesson..."
                        className="text-xs"
                      />
                      <PrimaryButton
                        type="button"
                        size="sm"
                        disabled={!activeLesson || noteStatus === "saving"}
                        onClick={() => void handleSaveNoteNow()}
                        className="w-full gap-1.5"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Save Note
                      </PrimaryButton>
                    </div>
                  )}

                  {/* TAB: DOWNLOADABLE FILES & SAVED LESSONS */}
                  {rightTab === "files" && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-[#14265B] dark:text-slate-100">
                          Lesson Resources ({activeLesson?.resources?.length ?? 0})
                        </p>
                        {!activeLesson?.resources ||
                        activeLesson.resources.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            No downloadable files attached to this lesson.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {activeLesson.resources.map((res) => (
                              <div
                                key={res.id}
                                className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 space-y-1.5 text-xs"
                              >
                                <p className="font-semibold text-[#14265B] dark:text-slate-100 truncate">
                                  {res.fileName}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {res.fileType} · {formatBytes(res.sizeBytes)}
                                </p>
                                {res.allowDownload ? (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => void handleOpenResource(res)}
                                    className="h-7 w-full text-xs gap-1"
                                  >
                                    <Download className="h-3 w-3 text-[#EF863E]" />
                                    Download / Open
                                  </Button>
                                ) : (
                                  <span className="text-[11px] text-amber-700">
                                    View-only resource
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-[#14265B] dark:text-slate-100">
                          Saved Lessons ({bookmarkedLessons.length})
                        </p>
                        {bookmarkedLessons.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            Click &ldquo;Save Lesson&rdquo; to bookmark lessons for quick review.
                          </p>
                        ) : (
                          <ul className="space-y-1">
                            {bookmarkedLessons.map((bl) => (
                              <li key={bl.id}>
                                <button
                                  type="button"
                                  onClick={() => setSelectedLessonId(bl.id)}
                                  className="w-full text-left rounded-md px-2 py-1.5 text-xs text-[#14265B] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 truncate flex items-center gap-1.5"
                                >
                                  <BookmarkCheck className="h-3.5 w-3.5 text-[#EF863E] shrink-0" />
                                  <span className="truncate">{bl.title}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB: RELATED QUIZZES, ASSIGNMENTS & SESSIONS */}
                  {rightTab === "tasks" && (
                    <div className="space-y-4">
                      {/* Quizzes */}
                      <div className="space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-[#14265B] dark:text-slate-100">
                          Quizzes ({cohortQuizzes.length})
                        </p>
                        {cohortQuizzes.length === 0 ? (
                          <p className="text-xs text-slate-500">No quizzes yet.</p>
                        ) : (
                          cohortQuizzes.map((q) => (
                            <div
                              key={q.id}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 space-y-1.5 text-xs"
                            >
                              <p className="font-semibold text-[#14265B] dark:text-slate-100">
                                {q.title}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {q.questionCount} questions · Pass {q.passingScore}%
                              </p>
                              {q.latestAttempt && q.latestAttempt.resultsReleased !== false && (
                                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  Latest: {q.latestAttempt.score}/{q.latestAttempt.maxScore}{" "}
                                  ({q.latestAttempt.passed ? "Passed" : "Not Passed"})
                                </p>
                              )}
                              <div className="flex flex-wrap gap-1.5">
                                {q.latestAttempt && (
                                  <SecondaryButton
                                    type="button"
                                    size="sm"
                                    onClick={() => {
                                      setQuizDialogMode("review");
                                      setActiveQuiz(q);
                                    }}
                                    className="h-7 flex-1 text-xs"
                                  >
                                    View Result
                                  </SecondaryButton>
                                )}
                                <PrimaryButton
                                  type="button"
                                  size="sm"
                                  disabled={!quizActionLabel(q)}
                                  onClick={() => {
                                    setQuizDialogMode("take");
                                    setActiveQuiz(q);
                                  }}
                                  className="h-7 flex-1 text-xs"
                                >
                                  {quizActionLabel(q) ?? quizUnavailableLabel(q)}
                                </PrimaryButton>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Assignments */}
                      <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-[#14265B] dark:text-slate-100">
                          Assignments ({cohortAssignments.length})
                        </p>
                        {cohortAssignments.length === 0 ? (
                          <p className="text-xs text-slate-500">No assignments yet.</p>
                        ) : (
                          cohortAssignments.map((a) => (
                            <div
                              key={a.id}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 space-y-1.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <p className="font-semibold text-[#14265B] dark:text-slate-100 truncate">
                                  {a.title}
                                </p>
                                {a.submission && (
                                  <StatusBadge status={a.submission.status} />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500">
                                Due {formatDate(a.dueDate)} · {a.maxScore} pts
                              </p>
                              {a.starterFiles && a.starterFiles.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {a.starterFiles.map((sf, sfIdx) =>
                                    sf.url ? (
                                      <a
                                        key={sfIdx}
                                        href={sf.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-[#14265B] dark:text-slate-200 hover:underline"
                                      >
                                        <Download className="h-2.5 w-2.5 text-[#EF863E]" />
                                        {sf.fileName}
                                      </a>
                                    ) : null
                                  )}
                                </div>
                              )}
                              {a.submission?.score !== null &&
                                a.submission?.score !== undefined && (
                                  <p className="text-[11px] font-semibold text-emerald-700">
                                    Score: {a.submission.score}/{a.maxScore}
                                  </p>
                                )}
                              <SecondaryButton
                                type="button"
                                size="sm"
                                onClick={() => {
                                  setSubmitTarget(a);
                                  setSubmissionText(a.submission?.textResponse ?? "");
                                }}
                                className="h-7 w-full text-xs"
                              >
                                {a.submission ? "Update Submission" : "Submit Work"}
                              </SecondaryButton>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Upcoming Live Sessions */}
                      {cohortSessions.length > 0 && (
                        <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                          <p className="text-xs font-bold uppercase tracking-wide text-[#14265B] dark:text-slate-100">
                            Live Sessions ({cohortSessions.length})
                          </p>
                          {cohortSessions.slice(0, 3).map((s) => (
                            <div
                              key={s.id}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 text-xs space-y-1"
                            >
                              <p className="font-semibold text-[#14265B] dark:text-slate-100">
                                {s.title}
                              </p>
                              <p className="text-[11px] text-slate-500 flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {formatDate(s.date)} · {s.startTime}
                              </p>
                              {s.meetingLink && (
                                <a
                                  href={s.meetingLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#EF863E] hover:underline"
                                >
                                  Join Session
                                  <ArrowRight className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* Instant Auto-Graded Quiz & Answer Review Dialog */}
        <StudentQuizDialog
          quiz={activeQuiz}
          initialMode={quizDialogMode}
          onClose={() => setActiveQuiz(null)}
          onSubmitted={async () => {
            await reload(true);
          }}
        />

        {/* Assignment Submission Modal */}
        <Dialog
          open={Boolean(submitTarget)}
          onOpenChange={(open) => !open && setSubmitTarget(null)}
        >
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="text-[#14265B] dark:text-slate-100">
                Submit Assignment — {submitTarget?.title}
              </DialogTitle>
              <DialogDescription>
                {submitTarget?.instructions || submitTarget?.description}
              </DialogDescription>
            </DialogHeader>
            {submitTarget && (
              <div className="space-y-2 text-xs">
                {(submitTarget.allowedFileTypes?.length || submitTarget.maxFileSizeMb) && (
                  <p className="text-[#64748B] dark:text-slate-400">
                    Allowed file types:{" "}
                    <strong>
                      {(submitTarget.allowedFileTypes ?? []).join(", ").toUpperCase()}
                    </strong>{" "}
                    · Max size: <strong>{submitTarget.maxFileSizeMb ?? 15} MB</strong>
                  </p>
                )}
                {submitTarget.starterFiles && submitTarget.starterFiles.length > 0 && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 space-y-1.5">
                    <p className="text-[11px] font-bold uppercase text-[#14265B] dark:text-slate-200">
                      Starter / Reference Files
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {submitTarget.starterFiles.map((sf, sfIdx) =>
                        sf.url ? (
                          <a
                            key={sfIdx}
                            href={sf.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-medium text-[#14265B] dark:text-slate-100 hover:bg-slate-100"
                          >
                            <Download className="h-3.5 w-3.5 text-[#EF863E]" />
                            {sf.fileName}
                          </a>
                        ) : null
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
            <form onSubmit={handleSubmitAssignment} className="space-y-4">
              <Textarea
                rows={6}
                value={submissionText}
                onChange={(e) => setSubmissionText(e.target.value)}
                placeholder="Write your assignment answer or paste your project URL..."
                required
              />
              <DialogFooter>
                <SecondaryButton
                  type="button"
                  onClick={() => setSubmitTarget(null)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" disabled={submittingAssignment}>
                  {submittingAssignment ? "Submitting..." : "Submit Assignment"}
                </PrimaryButton>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
