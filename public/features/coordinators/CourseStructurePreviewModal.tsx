"use client";

import * as React from "react";
import {
  AlertCircle,
  Archive,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Layers,
  Lock,
  MessageSquare,
  Paperclip,
  Send,
  ShieldCheck,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import {
  CoverFlyerBanner,
  DEFAULT_COVER_FLYER,
} from "@/components/shared/CoverFlyerBanner";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { CourseReview } from "@/features/coordinators/course-review";
import {
  CourseStudentPreview,
  type PreviewAssignment,
  type PreviewLesson,
  type PreviewQuiz,
} from "@/features/coordinators/CourseStudentPreview";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { cn } from "@/lib/utils/cn";
import { formatDate } from "@/lib/utils/formatters";
import { runSoon } from "@/lib/utils/run-soon";

type CourseStatus = "draft" | "under_review" | "published" | "unpublished" | "archived";

interface CourseStructureData {
  course: {
    id: string;
    title: string;
    summary: string;
    description: string;
    category: string;
    programName: string;
    activityName?: string | null;
    coverImage?: string | null;
    publishStatus: CourseStatus;
    status: string;
    review: CourseReview | null;
  };
  cohort: {
    id: string;
    name: string;
    status: string;
    enrolledCount: number;
  } | null;
  totals: {
    chapters: number;
    lessons: number;
    quizzes: number;
    assignments: number;
    enrolledLearners: number;
  };
  chapters: Array<{
    id: string;
    title: string;
    description: string;
    order: number;
    lessons: PreviewLesson[];
    quizzes: PreviewQuiz[];
    assignments: PreviewAssignment[];
  }>;
  generalLessons: PreviewLesson[];
  generalQuizzes: PreviewQuiz[];
  generalAssignments: PreviewAssignment[];
  viewer: { canPublish: boolean };
  validation: {
    readyToPublish: boolean;
    checks: Array<{
      key: string;
      label: string;
      passed: boolean;
      detail: string;
    }>;
  };
}

interface CourseStructurePreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: string | null;
  onOpenCurriculum?: (cohort: { id: string; name: string }) => void;
  onStatusChanged: () => Promise<void>;
}

const STATUS_BADGE_MAP: Record<string, { label: string; cls: string }> = {
  published: { label: "Open to students", cls: "bg-emerald-700 text-white" },
  draft: { label: "Not finished yet", cls: "bg-slate-600 text-white" },
  under_review: { label: "Being checked", cls: "bg-amber-600 text-white" },
  unpublished: { label: "Hidden", cls: "bg-slate-700 text-white" },
  archived: { label: "Closed", cls: "bg-red-700 text-white" },
};

export function CourseStructurePreviewModal({
  open,
  onOpenChange,
  courseId,
  onOpenCurriculum,
  onStatusChanged,
}: CourseStructurePreviewModalProps) {
  const [loading, setLoading] = React.useState(false);
  const [data, setData] = React.useState<CourseStructureData | null>(null);
  const [transitioning, setTransitioning] = React.useState<CourseStatus | null>(null);
  const [view, setView] = React.useState<"overview" | "student">("overview");
  const [note, setNote] = React.useState("");

  const loadStructure = React.useCallback(async () => {
    if (!courseId) return;
    setLoading(true);
    try {
      const res = await liveCoordinatorApi.getCourseStructure<CourseStructureData>(
        courseId
      );
      setData(res);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load course preview."
      );
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  React.useEffect(() => runSoon(() => {
    if (open && courseId) {
      setData(null);
      setNote("");
      setView("overview");
      void loadStructure();
    }
  }), [open, courseId, loadStructure]);

  const handleTransition = async (nextStatus: CourseStatus) => {
    if (!courseId) return;
    setTransitioning(nextStatus);
    try {
      await liveCoordinatorApi.updateCoursePublishStatus(courseId, nextStatus, note);
      setNote("");
      await invalidateEntityCache("opportunities");
      await invalidateEntityCache("programs");
      await invalidateEntityCache("learning");
      await loadStructure();
      await onStatusChanged();
      toast.success(
        nextStatus === "under_review"
          ? "The course is sent to be checked."
          : `Course is now ${(STATUS_BADGE_MAP[nextStatus]?.label ?? nextStatus).toLowerCase()}.`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save. Please try again."
      );
    } finally {
      setTransitioning(null);
    }
  };

  const badge =
    STATUS_BADGE_MAP[data?.course.publishStatus ?? "draft"] ??
    STATUS_BADGE_MAP.draft;

  const status: CourseStatus = data?.course.publishStatus ?? "draft";
  const canPublish = data?.viewer.canPublish ?? false;
  const review = data?.course.review ?? null;
  const studentSections = data
    ? [
        ...data.chapters.map((c) => ({ ...c, title: `${c.order}. ${c.title}` })),
        {
          id: "general",
          title: "Other course items",
          lessons: data.generalLessons,
          quizzes: data.generalQuizzes,
          assignments: data.generalAssignments,
        },
      ].filter((s) => s.lessons.length + s.quizzes.length + s.assignments.length > 0)
    : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#14265B] dark:text-slate-100">
            <Eye className="h-5 w-5 text-[#EF863E]" />
            Course preview
          </DialogTitle>
          <DialogDescription>
            Check the course, read it as a student would, then decide what happens next.
          </DialogDescription>
        </DialogHeader>

        {loading || !data ? (
          <div className="space-y-4">
            <Skeleton className="h-36 w-full rounded-xl" />
            <div className="grid grid-cols-5 gap-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-16 rounded-lg" />
              ))}
            </div>
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        ) : (
          <div className="space-y-5">
            {/* Course Hero Header */}
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              <div className="h-36 relative">
                <CoverFlyerBanner
                  src={data.course.coverImage || DEFAULT_COVER_FLYER}
                  alt={data.course.title}
                />
              </div>
              <div className="p-4 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className={badge.cls}>{badge.label}</Badge>
                    <Badge variant="outline">{data.course.programName}</Badge>
                    {data.course.category && (
                      <Badge variant="outline">{data.course.category}</Badge>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-[#14265B] dark:text-slate-100">
                    {data.course.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {data.course.summary || data.course.description}
                  </p>
                </div>

                {data.cohort && onOpenCurriculum && (
                  <SecondaryButton
                    type="button"
                    size="sm"
                    onClick={() => {
                      onOpenChange(false);
                      onOpenCurriculum({
                        id: data.cohort!.id,
                        name: data.cohort!.name,
                      });
                    }}
                    className="gap-1.5"
                  >
                    <Layers className="h-4 w-4 text-[#EF863E]" />
                    Change chapters and lessons
                  </SecondaryButton>
                )}
              </div>
            </div>

            {review?.note && status !== "published" && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#EF863E] p-4 text-sm">
                <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#C26227]" />
                <div className="space-y-1">
                  <p className="font-semibold text-[#14265B] dark:text-slate-100">
                    {review.status === "changes_requested"
                      ? `Changes requested${review.reviewedByName ? ` by ${review.reviewedByName}` : ""}`
                      : "Comment from the last review"}
                  </p>
                  <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">
                    {review.note}
                  </p>
                </div>
              </div>
            )}
            {status === "under_review" && review?.submittedAt && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Submitted {review.submittedByName ? `by ${review.submittedByName} ` : ""}on{" "}
                {formatDate(review.submittedAt)}
              </p>
            )}

            <div className="flex gap-1.5">
              {(
                [
                  { key: "overview", label: "Overview" },
                  { key: "student", label: "View as student" },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  aria-pressed={view === t.key}
                  onClick={() => setView(t.key)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-bold",
                    view === t.key
                      ? "border-[#14265B] bg-[#14265B] text-white"
                      : "border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {view === "student" ? (
              <CourseStudentPreview sections={studentSections} />
            ) : (
              <>
            {/* 5 Counting Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {[
                { label: "Chapters", value: data.totals.chapters },
                { label: "Lessons", value: data.totals.lessons },
                { label: "Quizzes", value: data.totals.quizzes },
                { label: "Assignments", value: data.totals.assignments },
                { label: "Students", value: data.totals.enrolledLearners },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-2 text-center"
                >
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {s.label}
                  </p>
                  <p className="text-xl font-bold text-[#14265B] dark:text-slate-100">
                    {s.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Pre-Publish Validation Panel */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#EF863E]" />
                  Ready for students?
                </p>
                <Badge
                  className={
                    data.validation.readyToPublish
                      ? "bg-emerald-700 text-white"
                      : "bg-amber-600 text-white"
                  }
                >
                  {data.validation.readyToPublish
                    ? "Ready"
                    : "Something is missing"}
                </Badge>
              </div>
              <div className="space-y-1.5">
                {data.validation.checks.map((chk) => (
                  <div
                    key={chk.key}
                    className="flex items-start justify-between gap-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800/50 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      {chk.passed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                      )}
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {chk.label}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 text-right">
                      {chk.detail}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Hierarchical Course Structure Tree */}
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                Everything in this course
              </p>

              {data.chapters.length === 0 &&
              data.generalLessons.length === 0 &&
              data.generalQuizzes.length === 0 &&
              data.generalAssignments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No chapters, lessons, quizzes, or assignments have been added yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {data.chapters.map((ch) => (
                    <div
                      key={ch.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden"
                    >
                      <div className="bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
                        <p className="text-xs font-bold text-[#14265B] dark:text-slate-100">
                          CHAPTER {ch.order}: {ch.title}
                        </p>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {ch.lessons.length} lessons · {ch.quizzes.length} quizzes ·{" "}
                          {ch.assignments.length} assignments
                        </span>
                      </div>
                      <ul className="divide-y divide-slate-100 dark:divide-slate-800 px-4 py-1 text-xs">
                        {ch.lessons.map((l) => (
                          <li
                            key={l.id}
                            className="py-2 flex items-center justify-between gap-2"
                          >
                            <span className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                              {l.type === "video" ? (
                                <Video className="h-3.5 w-3.5 text-[#EF863E]" />
                              ) : (
                                <BookOpen className="h-3.5 w-3.5 text-[#14265B] dark:text-slate-300" />
                              )}
                              <span>
                                Lesson {l.order}: {l.title}
                              </span>
                              {l.isLocked && (
                                <Lock className="h-3 w-3 text-amber-600" />
                              )}
                            </span>
                            <span className="flex items-center gap-2 text-[11px] text-slate-500">
                              <span className="uppercase">{l.type}</span>
                              {l.durationMinutes && (
                                <span className="inline-flex items-center gap-0.5">
                                  <Clock className="h-3 w-3" />
                                  {l.durationMinutes}m
                                </span>
                              )}
                              {l.resourceCount > 0 && (
                                <span className="inline-flex items-center gap-0.5">
                                  <Paperclip className="h-3 w-3" />
                                  {l.resourceCount}
                                </span>
                              )}
                            </span>
                          </li>
                        ))}
                        {ch.quizzes.map((q) => (
                          <li
                            key={q.id}
                            className="py-2 flex items-center justify-between gap-2 text-slate-800 dark:text-slate-200"
                          >
                            <span className="flex items-center gap-2 font-medium">
                              <ClipboardCheck className="h-3.5 w-3.5 text-[#EF863E]" />
                              Quiz: {q.title}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {q.questionCount} questions · {q.totalMarks} marks · pass mark{" "}
                              {q.passingScore}%
                            </span>
                          </li>
                        ))}
                        {ch.assignments.map((a) => (
                          <li
                            key={a.id}
                            className="py-2 flex items-center justify-between gap-2 text-slate-800 dark:text-slate-200"
                          >
                            <span className="flex items-center gap-2 font-medium">
                              <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                              Assignment: {a.title}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              Due {formatDate(a.dueDate)} · {a.maxScore} marks
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}

                  {(data.generalLessons.length > 0 ||
                    data.generalQuizzes.length > 0 ||
                    data.generalAssignments.length > 0) && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
                      <div className="bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                        <p className="text-xs font-bold text-[#14265B] dark:text-slate-100">
                          FOR THE WHOLE COURSE
                        </p>
                      </div>
                      <ul className="divide-y divide-slate-100 dark:divide-slate-800 px-4 py-1 text-xs">
                        {data.generalLessons.map((l) => (
                          <li key={l.id} className="py-2 flex items-center gap-2">
                            <FileText className="h-3.5 w-3.5 text-slate-500" />
                            <span>{l.title}</span>
                          </li>
                        ))}
                        {data.generalQuizzes.map((q) => (
                          <li key={q.id} className="py-2 flex items-center gap-2">
                            <ClipboardCheck className="h-3.5 w-3.5 text-[#EF863E]" />
                            <span>Quiz: {q.title}</span>
                          </li>
                        ))}
                        {data.generalAssignments.map((a) => (
                          <li key={a.id} className="py-2 flex items-center gap-2">
                            <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Assignment: {a.title}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

              </>
            )}

            <CourseStatusActions
              status={status}
              canPublish={canPublish}
              ready={data.validation.readyToPublish}
              busy={transitioning}
              note={note}
              onNoteChange={setNote}
              onChange={(next) => void handleTransition(next)}
            />
          </div>
        )}

        <DialogFooter>
          <SecondaryButton type="button" onClick={() => onOpenChange(false)}>
            Close
          </SecondaryButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CourseStatusActions({
  status,
  canPublish,
  ready,
  busy,
  note,
  onNoteChange,
  onChange,
}: {
  status: CourseStatus;
  canPublish: boolean;
  ready: boolean;
  busy: CourseStatus | null;
  note: string;
  onNoteChange: (note: string) => void;
  onChange: (next: CourseStatus) => void;
}) {
  const reviewing = canPublish && status === "under_review";
  const isBusy = busy !== null;
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
      {reviewing && (
        <div className="space-y-1.5">
          <label
            htmlFor="course-review-note"
            className="text-xs font-semibold text-[#14265B] dark:text-slate-100"
          >
            Comment for the coordinator (needed when you request changes)
          </label>
          <Textarea
            id="course-review-note"
            value={note}
            maxLength={1000}
            onChange={(e) => onNoteChange(e.target.value)}
            placeholder="For example: Lesson 2 has no video. Please add one."
          />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {canPublish && status !== "published" && (
          <PrimaryButton
            type="button"
            size="sm"
            disabled={isBusy || !ready}
            loading={busy === "published"}
            onClick={() => onChange("published")}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {reviewing ? "Accept and open to students" : "Open to students"}
          </PrimaryButton>
        )}
        {!canPublish && status !== "published" && status !== "under_review" && (
          <PrimaryButton
            type="button"
            size="sm"
            disabled={isBusy || !ready}
            loading={busy === "under_review"}
            onClick={() => onChange("under_review")}
          >
            <Send className="h-3.5 w-3.5" />
            Send to be checked
          </PrimaryButton>
        )}
        {status === "under_review" && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy || (reviewing && note.trim().length < 5)}
            onClick={() => onChange("draft")}
          >
            {reviewing ? "Ask for changes" : "Take it back"}
          </Button>
        )}
        {status === "published" && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => onChange("unpublished")}
          >
            <EyeOff className="h-3.5 w-3.5" />
            Hide from students
          </Button>
        )}
        {status !== "archived" && status !== "under_review" && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => onChange("archived")}
            className="border-red-200 text-red-700 hover:bg-red-50"
          >
            <Archive className="h-3.5 w-3.5" />
            Close for good
          </Button>
        )}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {!ready && status !== "published"
          ? "Finish the items marked above before this course can go further."
          : status === "under_review" && !canPublish
            ? "A manager is checking this course. You get a message when they decide."
            : status === "published" && !canPublish
              ? "If you hide this course, someone must accept it again before students see it."
              : "Students see only courses that are open to them. Their progress is always kept."}
      </p>
    </div>
  );
}
