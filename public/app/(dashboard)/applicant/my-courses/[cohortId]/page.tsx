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
  List,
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
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  quizActionLabel,
  quizUnavailableLabel,
} from "@/features/student/quiz-status";
import { StudentQuizDialog } from "@/features/student/StudentQuizDialog";
import {
  useStudentWorkspace,
  type StudentAssignmentItem,
  type StudentLessonResource,
  type StudentMaterialItem,
  type StudentQuizItem,
} from "@/features/student/useStudentWorkspace";
import { submitLabel } from "@/features/student/assignment-status";
import {
  AssignmentHelp,
  marksLabel,
  SubmissionSummary,
  SubmitAssignmentDialog,
} from "@/features/student/AssignmentParts";
import { isUpcomingClass } from "@/features/student/learner-data";
import { LessonVideo } from "@/features/student/LessonVideo";
import { LessonText } from "@/features/student/LessonText";
import { useLanguage } from "@/lib/i18n/useLanguage";
import { useStudyTools } from "@/features/student/useStudyTools";
import { useLessonNote } from "@/features/student/useLessonNote";
import { liveLearningApi } from "@/lib/api/live-services";
import { formatDate } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";
import { LessonQuestions } from "@/features/community/LessonQuestions";
import { LessonHelper } from "@/features/ai-practice/LessonHelper";
import { resolveMediaPlayer } from "@/lib/utils/media-player";
import { runSoon } from "@/lib/utils/run-soon";
import { useChanged } from "@/lib/hooks/useChanged";

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "External";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function CourseClassroomPage() {
  const { t: tr } = useLanguage();
  const params = useParams();
  const searchParams = useSearchParams();
  const cohortId = String(params?.cohortId ?? "");
  const requestedLessonId = searchParams?.get("lesson") ?? null;

  const { data, loading, reload } = useStudentWorkspace();
  const studyTools = useStudyTools();
  const { t } = useLanguage();

  const [selectedLessonId, setSelectedLessonId] = React.useState<string | null>(null);
  const [expandedChapters, setExpandedChapters] = React.useState<Record<string, boolean>>({});
  const [rightTab, setRightTab] = React.useState<"notes" | "files" | "tasks">(
    searchParams?.get("tab") === "tasks" ? "tasks" : "notes"
  );
  const [showTranscript, setShowTranscript] = React.useState(false);

  // On phones the lesson list opens in a panel, and the page moves to what was chosen.
  const [listOpen, setListOpen] = React.useState(false);
  const lessonRef = React.useRef<HTMLDivElement>(null);
  const tasksRef = React.useRef<HTMLDivElement>(null);
  // A new object for each request, so asking for the same part twice scrolls twice.
  const [partToShow, setPartToShow] = React.useState<{ name: "lesson" | "tasks" } | null>(null);
  const showPart = (name: "lesson" | "tasks") => {
    setListOpen(false);
    setPartToShow({ name });
  };
  React.useEffect(() => {
    if (!partToShow) return;
    // The panel holds the page still until it has closed.
    const timer = window.setTimeout(() => {
      const part = (partToShow.name === "lesson" ? lessonRef : tasksRef).current;
      if (part && window.matchMedia("(max-width: 1023px)").matches) {
        part.scrollIntoView({ block: "start" });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [partToShow]);
  const openLesson = (id: string) => {
    setSelectedLessonId(id);
    showPart("lesson");
  };
  const openTasks = () => {
    setRightTab("tasks");
    showPart("tasks");
  };

  // Completion & Bookmark states
  const [completingId, setCompletingId] = React.useState<string | null>(null);
  const [bookmarkingId, setBookmarkingId] = React.useState<string | null>(null);

  // Quiz Modal state
  const [activeQuiz, setActiveQuiz] = React.useState<StudentQuizItem | null>(null);
  const [quizDialogMode, setQuizDialogMode] = React.useState<"take" | "review">("take");

  // Assignment Submission Modal state
  const [submitTarget, setSubmitTarget] = React.useState<StudentAssignmentItem | null>(null);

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
    () =>
      (data?.sessions ?? []).filter((s) => s.cohortId === cohortId && isUpcomingClass(s)),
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
  React.useEffect(() => runSoon(() => {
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
  }), [orderedFlatLessons, requestedLessonId, selectedLessonId, isLessonLockedForLearner]);

  // Expand all chapters by default
  React.useEffect(() => runSoon(() => {
    if (chapterGroups.length === 0) return;
    setExpandedChapters((prev) => {
      const next = { ...prev };
      for (const g of chapterGroups) {
        if (next[g.key] === undefined) next[g.key] = true;
      }
      return next;
    });
  }), [chapterGroups]);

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

  if (useChanged(activeLesson?.id)) setShowTranscript(false);

  // A link to the tasks opens the page at the tasks.
  const tasksRequested = searchParams?.get("tab") === "tasks";
  const courseReady = course !== null;
  React.useEffect(() => {
    const lesson = lessonRef.current;
    if (!tasksRequested || !courseReady || !lesson) return;
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    // The lesson above is still loading and growing, so stay on the tasks until it is done.
    const observer = new ResizeObserver(() =>
      tasksRef.current?.scrollIntoView({ block: "start" })
    );
    const stop = () => observer.disconnect();
    observer.observe(lesson);
    const timer = window.setTimeout(stop, 5000);
    window.addEventListener("pointerdown", stop, { once: true });
    window.addEventListener("wheel", stop, { once: true });
    return () => {
      stop();
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", stop);
      window.removeEventListener("wheel", stop);
    };
  }, [tasksRequested, courseReady]);

  const {
    note,
    status: noteStatus,
    change: changeNote,
    saveNow: saveNoteNow,
  } = useLessonNote(activeLesson?.id ?? null, activeLesson?.personalNote ?? "");

  const handleSaveNoteNow = async () => {
    if (await saveNoteNow()) toast.success(tr("Note saved."));
    else toast.error(tr("Could not save your note. Please try again."));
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
          tr("Lesson finished. Next: \"{0}\".", upcoming.title)
        );
      } else {
        toast.success(
          tr("Lesson finished. You are at {0}%.", res.progressPercent)
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Could not save. Please try again.")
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
        res.bookmarked ? tr("Lesson bookmarked.") : tr("Bookmark removed.")
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Could not update bookmark.")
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
          err instanceof Error ? err.message : tr("Could not download file.")
        );
      }
    }
  };

  const bookmarkedLessons = React.useMemo(
    () => orderedFlatLessons.filter((l) => l.bookmarked),
    [orderedFlatLessons]
  );

  const player = resolveMediaPlayer(activeLesson?.url ?? null);

  const lessonList = (
    <>
      {chapterGroups.length === 0 ? (
        <p className="p-4 text-center text-xs text-slate-500">
          {tr("Your teacher has not added lessons yet.")}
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
                <span className="truncate">{tr(group.title)}</span>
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
                                  ? tr("Finish \"{0}\" first.", blocking.title)
                                  : tr("Finish the lesson before this one first.")
                              );
                              return;
                            }
                            openLesson(lesson.id);
                          }}
                          className={cn(
                            "w-full flex items-start gap-2 px-3 py-2.5 text-left text-sm transition-colors lg:text-xs",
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
                                {tr("Lesson")}{" "}{flatIdx + 1}:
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
                                <span>{lesson.durationMinutes}{" "}{tr("min")}</span>
                              )}
                              {locked && <span>{tr("Locked")}</span>}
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
              onClick={openTasks}
              className="w-full flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs font-medium text-[#14265B] dark:text-slate-200 hover:bg-slate-100"
            >
              <span className="flex items-center gap-1.5">
                <ClipboardCheck className="h-3.5 w-3.5 text-[#EF863E]" />
                {tr("Course Quizzes")}
              </span>
              <Badge variant="outline" className="text-[10px]">
                {cohortQuizzes.length}
              </Badge>
            </button>
          )}
          {cohortAssignments.length > 0 && (
            <button
              type="button"
              onClick={openTasks}
              className="w-full flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs font-medium text-[#14265B] dark:text-slate-200 hover:bg-slate-100"
            >
              <span className="flex items-center gap-1.5">
                <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                {tr("Assignments")}
              </span>
              <Badge variant="outline" className="text-[10px]">
                {cohortAssignments.length}
              </Badge>
            </button>
          )}
        </div>
      )}
    </>
  );

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell
        role="applicant"
        pageTitle={course?.cohortName ?? tr("My Course")}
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
                {tr("Course not found")}
              </p>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                {tr("You need a place in this course to open it.")}
              </p>
              <PrimaryButton size="sm" asChild>
                <Link href="/applicant/my-courses">{tr("Back to My Courses")}</Link>
              </PrimaryButton>
            </CardContent>
          </Card>
        ) : course.accessExpired ? (
          <Card>
            <CardContent className="py-14 text-center space-y-3">
              <Clock className="mx-auto h-10 w-10 text-slate-400" />
              <p className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                {tr("Your access to this course has ended")}
              </p>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                {tr("Access ended on")}{" "}{formatDate(course.accessEndsAt ?? "")}{tr(". Write to the Songa team if you need more time.")}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <SecondaryButton size="sm" asChild>
                  <Link href="/applicant/my-courses">{tr("Back to My Courses")}</Link>
                </SecondaryButton>
                <PrimaryButton size="sm" asChild>
                  <Link href="/applicant/messages">{tr("Ask for more time")}</Link>
                </PrimaryButton>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4 max-lg:pb-[calc(72px+env(safe-area-inset-bottom))]">
            {/* Classroom Course Progress & Contents Overview */}
            <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="bg-[#14265B] text-white p-3 space-y-2 lg:p-5 lg:space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 lg:gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href="/applicant/my-courses"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1 text-xs font-semibold text-white hover:bg-white/25 max-lg:min-h-10"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>{t("Back")}</span>
                      </Link>
                      <span className="text-xs font-medium text-slate-200">
                        {course.programName}
                      </span>
                    </div>
                    <h2 className="font-serif text-lg sm:text-xl font-bold pt-1 lg:truncate">
                      {course.cohortName}
                    </h2>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-xs text-slate-200">
                      {course.completedLessons}{" "}{tr("of")}{" "}{course.totalLessons}{" "}{tr("lessons finished")}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 lg:space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-200">{t("Course progress")}</span>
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
                        toast.info(tr("Finish the lesson before this one first."));
                        return;
                      }
                      openLesson(nextIncompleteLesson.id);
                    }}
                    className="hidden w-full rounded-full bg-white text-[#14265B] hover:bg-slate-100 py-2.5 px-4 text-sm font-bold transition-colors lg:flex items-center justify-center gap-2"
                  >
                    <PlayCircle className="h-4 w-4 text-[#EF863E]" />
                    <span>
                      {course.progressPercent >= 100
                        ? tr("Review my lessons")
                        : tr("Continue Learning")}
                    </span>
                  </button>
                )}
              </div>

              {chapterGroups.length > 0 && (
                <div className="hidden p-4 border-t border-[#E5E7EB] dark:border-slate-800 space-y-2.5 lg:block">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-200">
                    {tr("Course contents")}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {chapterGroups.map((group, idx) => {
                      const modStatus = getModuleStatus(group.lessons);
                      const hasModulePrefix = /^(module|chapter)\s+\d+/i.test(group.title);
                      const label = hasModulePrefix
                        ? group.title
                        : `Chapter ${idx + 1}: ${group.title}`;
                      return (
                        <button
                          key={group.key}
                          type="button"
                          onClick={() => {
                            if (modStatus === "Locked") {
                              toast.info(
                                tr("Finish the lessons before this part first.")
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
                              openLesson(firstUnlocked.id);
                            } else if (group.lessons[0]) {
                              openLesson(group.lessons[0].id);
                            }
                          }}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                            modStatus === "Locked"
                              ? "border-slate-200 bg-slate-50/70 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40"
                              : "border-[#E5E7EB] bg-white hover:bg-slate-50 text-[#14265B] dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-100"
                          )}
                        >
                          <span className="truncate font-semibold">{tr(label)}</span>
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
                            {tr(modStatus)}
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
              <Card className="hidden lg:block lg:col-span-4 xl:col-span-3 border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <CardHeader className="border-b border-[#E5E7EB] dark:border-slate-800 py-3 px-4">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                    {t("Lessons")}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-2 max-h-[680px] overflow-y-auto space-y-2">
                  {lessonList}
                </CardContent>
              </Card>

              {/* CENTER COLUMN: Main Learning Stage */}
              <div ref={lessonRef} className="min-w-0 scroll-mt-20 space-y-4 lg:col-span-8 lg:space-y-6 xl:col-span-6">
              <Card className="border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900">
                {!activeLesson ? (
                  <CardContent className="py-16 text-center space-y-2">
                    <BookOpen className="mx-auto h-10 w-10 text-slate-400" />
                    <p className="font-semibold text-sm text-[#14265B] dark:text-slate-100">
                      {orderedFlatLessons.length === 0
                        ? tr("Your teacher has not added lessons yet")
                        : tr("Choose a lesson to start")}
                    </p>
                  </CardContent>
                ) : (
                  <CardContent className="p-4 space-y-4 sm:p-5 sm:space-y-5">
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
                              {activeLesson.durationMinutes}{" "}{tr("min")}
                            </span>
                          )}
                        </div>
                        {activeLesson.completed && (
                          <Badge className="bg-emerald-700 text-white gap-1 text-[11px]">
                            <CheckCircle2 className="h-3 w-3" />
                            {tr("Completed")}
                          </Badge>
                        )}
                      </div>
                      <h3 className="font-serif text-xl font-bold text-[#14265B] dark:text-slate-100">
                        {activeLesson.title}
                      </h3>
                      {activeLesson.description && (
                        <p className="text-sm text-slate-600 dark:text-slate-300 lg:text-xs">
                          {activeLesson.description}
                        </p>
                      )}
                    </div>

                    {/* Video / Media Stage */}
                    {(player.kind === "iframe" || player.kind === "video") &&
                      (studyTools.data || studyTools.error ? (
                        <LessonVideo
                          key={activeLesson.id}
                          lessonId={activeLesson.id}
                          title={activeLesson.title}
                          kind={player.kind}
                          src={player.src}
                          poster={activeLesson.videoThumbnailUrl}
                          captionsUrl={activeLesson.videoCaptionsUrl}
                          saved={studyTools.data?.videoPositions.find(
                            (v) => v.lessonId === activeLesson.id
                          )}
                        />
                      ) : (
                        <Skeleton className="aspect-video w-full rounded-xl" />
                      ))}

                    {player.kind === "link" && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <FileText className="h-5 w-5 text-[#EF863E]" />
                          <div>
                            <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100">
                              {tr("Lesson link")}
                            </p>
                            <p className="text-[11px] text-slate-500 break-all line-clamp-2">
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
                            <span>{tr("Open")}</span>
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
                            {tr("What you will learn")}
                          </p>
                          <ul className="space-y-1.5">
                            {activeLesson.learningObjectives.map((obj, idx) => (
                              <li
                                key={idx}
                                className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200 lg:text-xs"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                <span>{obj}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                    {!activeLesson.url &&
                      !activeLesson.contentMarkdown &&
                      !activeLesson.practicalInstructions &&
                      !activeLesson.description &&
                      !activeLesson.resources?.length && (
                        <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-600 p-4 text-sm text-slate-600 dark:text-slate-300">
                          {tr("There is nothing in this lesson yet. Please ask your teacher about it.")}
                        </p>
                      )}

                    {/* Written Reading Notes */}
                    {activeLesson.contentMarkdown && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100 flex items-center gap-1.5">
                          <BookOpen className="h-4 w-4 text-[#EF863E]" />
                          {tr("Read")}
                        </p>
                        <div className="text-base leading-relaxed text-slate-700 dark:text-slate-200 lg:text-sm">
                          <LessonText text={activeLesson.contentMarkdown} />
                        </div>
                      </div>
                    )}

                    {/* Practical Exercise Instructions */}
                    {activeLesson.practicalInstructions && (
                      <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                          <Code2 className="h-4 w-4" />
                          {tr("Practice")}
                        </p>
                        <div className="text-base leading-relaxed text-slate-700 dark:text-slate-200 lg:text-sm">
                          <LessonText text={activeLesson.practicalInstructions} />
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
                            {tr("Video Transcript")}
                          </span>
                          {showTranscript ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </button>
                        {showTranscript && (
                          <div className="p-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-wrap lg:text-xs">
                            {activeLesson.videoTranscript}
                          </div>
                        )}
                      </div>
                    )}

                    {!activeLesson.isLocked && (
                      <LessonHelper
                        cohortId={activeLesson.cohortId}
                        programName={course.programName}
                        lesson={activeLesson}
                      />
                    )}

                    {/* Lesson Controls Footer */}
                    {activeLesson.completed && nextLesson && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>
                            {tr("Lesson finished. Next:")}{" "}
                            <strong className="underline">{nextLesson.title}</strong>.
                          </span>
                        </div>
                        <PrimaryButton
                          type="button"
                          size="sm"
                          onClick={() => openLesson(nextLesson.id)}
                          className="gap-1.5 shrink-0 max-lg:hidden"
                        >
                          <span>{t("Continue")}</span>
                          <ArrowRight className="h-4 w-4" />
                        </PrimaryButton>
                      </div>
                    )}

                    <div className="border-t border-slate-200 dark:border-slate-800 pt-4 flex flex-wrap items-center justify-between gap-2 max-lg:[&>button]:hidden">
                      <SecondaryButton
                        type="button"
                        size="sm"
                        disabled={!prevLesson}
                        onClick={() =>
                          prevLesson && openLesson(prevLesson.id)
                        }
                        className="gap-1"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        {t("Previous")}
                      </SecondaryButton>

                      <div className="flex flex-wrap items-center gap-2 max-lg:w-full max-lg:*:flex-1">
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
                          {activeLesson.bookmarked ? tr("Saved") : tr("Save Lesson")}
                        </Button>

                        {!activeLesson.completed && (
                          <PrimaryButton
                            type="button"
                            size="sm"
                            disabled={completingId === activeLesson.id}
                            onClick={() => void handleMarkComplete(activeLesson)}
                            className="gap-1.5 max-lg:hidden"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            {completingId === activeLesson.id
                              ? tr("Saving...")
                              : tr("I finished this lesson")}
                          </PrimaryButton>
                        )}
                      </div>

                      {activeLesson.completed && nextLesson ? (
                        <PrimaryButton
                          type="button"
                          size="sm"
                          onClick={() => openLesson(nextLesson.id)}
                          className="gap-1.5"
                        >
                          <span>{t("Continue")}</span>
                          <ArrowRight className="h-4 w-4" />
                        </PrimaryButton>
                      ) : (
                        <SecondaryButton
                          type="button"
                          size="sm"
                          disabled={!nextLesson || !activeLesson.completed}
                          title={
                            nextLesson && !activeLesson.completed
                              ? tr("Finish this lesson first to unlock the next lesson")
                              : undefined
                          }
                          onClick={() => {
                            if (!nextLesson) return;
                            if (!activeLesson.completed) {
                              toast.info(
                                tr("Finish this lesson first.")
                              );
                              return;
                            }
                            openLesson(nextLesson.id);
                          }}
                          className="gap-1"
                        >
                          {nextLesson && !activeLesson.completed ? (
                            <Lock className="h-3.5 w-3.5" />
                          ) : null}
                          {nextLesson && !activeLesson.completed ? tr("Locked") : tr("Continue")}
                          <ChevronRight className="h-4 w-4" />
                        </SecondaryButton>
                      )}
                    </div>
                  </CardContent>
                )}
              </Card>
              {activeLesson && !activeLesson.isLocked && (
                <LessonQuestions key={activeLesson.id} lessonId={activeLesson.id} />
              )}
              </div>

              {/* RIGHT COLUMN: Notes, Downloadable Files & Course Tasks */}
              <Card ref={tasksRef} className="min-w-0 scroll-mt-20 lg:col-span-8 lg:col-start-5 xl:col-span-3 xl:col-start-auto border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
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
                        <span>{tr(t.label)}</span>
                      </button>
                    );
                  })}
                </div>

                <CardContent className="p-4 space-y-4 xl:max-h-[640px] xl:overflow-y-auto">
                  {/* TAB: PERSONAL NOTES (auto-saved to Neon) */}
                  {rightTab === "notes" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-[#14265B] dark:text-slate-100">
                          {tr("My notes for this lesson")}
                        </p>
                        <span className="text-[11px] text-slate-500">
                          {noteStatus === "saving"
                            ? tr("Saving...")
                            : noteStatus === "saved"
                            ? tr("Saved")
                            : noteStatus === "failed"
                            ? tr("Not saved")
                            : tr("Saves by itself")}
                        </span>
                      </div>
                      <Textarea
                        rows={10}
                        disabled={!activeLesson}
                        aria-label={tr("My notes for this lesson")}
                        value={note}
                        onChange={(e) => changeNote(e.target.value)}
                        placeholder={tr("Write what you learned or what you want to ask...")}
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
                        {tr("Save Note")}
                      </PrimaryButton>
                    </div>
                  )}

                  {/* TAB: DOWNLOADABLE FILES & SAVED LESSONS */}
                  {rightTab === "files" && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-[#14265B] dark:text-slate-100">
                          {tr("Lesson files (")}{activeLesson?.resources?.length ?? 0})
                        </p>
                        {!activeLesson?.resources ||
                        activeLesson.resources.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            {tr("This lesson has no files.")}
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {activeLesson.resources.map((res) => (
                              <div
                                key={res.id}
                                className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 space-y-1.5 text-sm lg:text-xs"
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
                                    {tr("Download / Open")}
                                  </Button>
                                ) : (
                                  <span className="text-[11px] text-amber-700">
                                    {tr("Download not available")}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-[#14265B] dark:text-slate-100">
                          {tr("Saved Lessons (")}{bookmarkedLessons.length})
                        </p>
                        {bookmarkedLessons.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            {tr("Click “Save Lesson” to keep a lesson here.")}
                          </p>
                        ) : (
                          <ul className="space-y-1">
                            {bookmarkedLessons.map((bl) => (
                              <li key={bl.id}>
                                <button
                                  type="button"
                                  onClick={() => openLesson(bl.id)}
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
                          {tr("Quizzes (")}{cohortQuizzes.length})
                        </p>
                        {cohortQuizzes.length === 0 ? (
                          <p className="text-xs text-slate-500">{tr("No quizzes yet.")}</p>
                        ) : (
                          cohortQuizzes.map((q) => (
                            <div
                              key={q.id}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 space-y-1.5 text-sm lg:text-xs"
                            >
                              <p className="font-semibold text-[#14265B] dark:text-slate-100">
                                {q.title}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {q.questionCount} {q.questionCount === 1 ? tr("question") : tr("questions")} · {q.passingScore}{tr("% to pass")}
                              </p>
                              {q.latestAttempt && q.latestAttempt.resultsReleased !== false && (
                                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  {tr("Latest:")}{" "}{q.latestAttempt.score}/{q.latestAttempt.maxScore}{" "}
                                  ({q.latestAttempt.passed ? tr("Passed") : tr("Not passed")})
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
                                    {tr("See result")}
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
                                  {tr(quizActionLabel(q)) ?? tr(quizUnavailableLabel(q))}
                                </PrimaryButton>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Assignments */}
                      <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-[#14265B] dark:text-slate-100">
                          {tr("Assignments (")}{cohortAssignments.length})
                        </p>
                        {cohortAssignments.length === 0 ? (
                          <p className="text-xs text-slate-500">{tr("No assignments yet.")}</p>
                        ) : (
                          cohortAssignments.map((a) => (
                            <div
                              key={a.id}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 space-y-1.5 text-sm lg:text-xs"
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
                                {tr("Due")}{" "}{formatDate(a.dueDate)} · {tr(marksLabel(a))}
                              </p>
                              <AssignmentHelp assignment={a} />
                              <SubmissionSummary assignment={a} />
                              {submitLabel(a) && (
                                <SecondaryButton
                                  type="button"
                                  size="sm"
                                  onClick={() => setSubmitTarget(a)}
                                  className="h-7 w-full text-xs"
                                >
                                  {tr(submitLabel(a))}
                                </SecondaryButton>
                              )}
                            </div>
                          ))
                        )}
                      </div>

                      {/* Upcoming Live Sessions */}
                      {cohortSessions.length > 0 && (
                        <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                          <p className="text-xs font-bold uppercase tracking-wide text-[#14265B] dark:text-slate-100">
                            {tr("Next Live Classes (")}{cohortSessions.length})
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
                                  {tr("Join class")}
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

            {/* PHONES: the lesson buttons, always in reach of the thumb */}
            <nav
              aria-label={tr("Lesson buttons")}
              className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-[#E5E7EB] bg-white px-3 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] lg:hidden dark:border-slate-800"
            >
              <div className="mx-auto flex max-w-xl items-center gap-2">
                <SecondaryButton
                  type="button"
                  aria-label={tr("Lesson before this one")}
                  disabled={!prevLesson}
                  onClick={() => prevLesson && openLesson(prevLesson.id)}
                  className="h-11 w-11 shrink-0 px-0"
                >
                  <ChevronLeft className="h-5 w-5" />
                </SecondaryButton>
                <SecondaryButton
                  type="button"
                  onClick={() => setListOpen(true)}
                  className="h-11 shrink-0 gap-1.5 px-3"
                >
                  <List className="h-4 w-4" />
                  {t("Lessons")}
                </SecondaryButton>
                {activeLesson && !activeLesson.completed ? (
                  <PrimaryButton
                    type="button"
                    disabled={completingId === activeLesson.id}
                    onClick={() => void handleMarkComplete(activeLesson)}
                    className="h-11 min-w-0 flex-1 gap-1.5 px-2"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {completingId === activeLesson.id ? tr("Saving...") : tr("I finished")}
                  </PrimaryButton>
                ) : activeLesson && nextLesson ? (
                  <PrimaryButton
                    type="button"
                    onClick={() => openLesson(nextLesson.id)}
                    className="h-11 min-w-0 flex-1 gap-1.5 px-2"
                  >
                    {tr("Continue")}
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </PrimaryButton>
                ) : (
                  <PrimaryButton
                    type="button"
                    onClick={openTasks}
                    className="h-11 min-w-0 flex-1 gap-1.5 px-2"
                  >
                    <ClipboardCheck className="h-4 w-4 shrink-0" />
                    {t("Tasks")}
                  </PrimaryButton>
                )}
              </div>
            </nav>

            <Sheet open={listOpen} onOpenChange={setListOpen}>
              <SheetContent
                side="left"
                aria-describedby={undefined}
                className="w-[88vw] max-w-sm p-0 dark:bg-slate-900"
              >
                <SheetHeader className="mb-0 border-b border-[#E5E7EB] py-4 pl-4 pr-14 dark:border-slate-800">
                  <SheetTitle>{tr("Lessons")}</SheetTitle>
                </SheetHeader>
                <div className="flex-1 space-y-2 overflow-y-auto p-2 pb-[calc(16px+env(safe-area-inset-bottom))]">
                  {lessonList}
                </div>
              </SheetContent>
            </Sheet>
          </div>
        )}

        {/* Instant Auto-Graded Quiz & Answer Review Dialog */}
        <StudentQuizDialog
          quiz={activeQuiz && (data?.quizzes.find((q) => q.id === activeQuiz.id) ?? activeQuiz)}
          initialMode={quizDialogMode}
          onClose={() => setActiveQuiz(null)}
          onSubmitted={async () => {
            await reload(true);
          }}
        />

        <SubmitAssignmentDialog
          assignment={submitTarget}
          onClose={() => setSubmitTarget(null)}
          onSubmitted={() => reload(true)}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
