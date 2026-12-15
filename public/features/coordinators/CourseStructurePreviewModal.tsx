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
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { formatDate } from "@/lib/utils/formatters";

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
    publishStatus: "draft" | "under_review" | "published" | "unpublished" | "archived";
    status: string;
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
    lessons: Array<{
      id: string;
      title: string;
      type: string;
      order: number;
      durationMinutes?: number | null;
      isLocked: boolean;
      resourceCount: number;
    }>;
    quizzes: Array<{
      id: string;
      title: string;
      questionCount: number;
      totalMarks: number;
      passingScore: number;
    }>;
    assignments: Array<{
      id: string;
      title: string;
      assignmentType: string;
      dueDate: string;
      maxScore: number;
    }>;
  }>;
  generalLessons: Array<{
    id: string;
    title: string;
    type: string;
    order: number;
    durationMinutes?: number | null;
    isLocked: boolean;
    resourceCount: number;
  }>;
  generalQuizzes: Array<{
    id: string;
    title: string;
    questionCount: number;
    totalMarks: number;
    passingScore: number;
  }>;
  generalAssignments: Array<{
    id: string;
    title: string;
    assignmentType: string;
    dueDate: string;
    maxScore: number;
  }>;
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
  published: { label: "Published", cls: "bg-emerald-700 text-white" },
  draft: { label: "Draft", cls: "bg-slate-600 text-white" },
  under_review: { label: "Under Review", cls: "bg-amber-600 text-white" },
  unpublished: { label: "Unpublished", cls: "bg-slate-700 text-white" },
  archived: { label: "Archived", cls: "bg-red-700 text-white" },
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
  const [transitioning, setTransitioning] = React.useState<string | null>(null);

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

  React.useEffect(() => {
    if (open && courseId) {
      void loadStructure();
    }
  }, [open, courseId, loadStructure]);

  const handleTransition = async (
    nextStatus: "draft" | "under_review" | "published" | "unpublished" | "archived"
  ) => {
    if (!courseId) return;
    setTransitioning(nextStatus);
    try {
      await liveCoordinatorApi.updateCoursePublishStatus(courseId, nextStatus);
      await invalidateEntityCache("opportunities");
      await invalidateEntityCache("programs");
      await invalidateEntityCache("learning");
      await loadStructure();
      await onStatusChanged();
      toast.success(
        `Course status updated to "${STATUS_BADGE_MAP[nextStatus]?.label ?? nextStatus}". Existing learner progress preserved.`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update publish status."
      );
    } finally {
      setTransitioning(null);
    }
  };

  const badge =
    STATUS_BADGE_MAP[data?.course.publishStatus ?? "draft"] ??
    STATUS_BADGE_MAP.draft;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#14265B] dark:text-slate-100">
            <Eye className="h-5 w-5 text-[#EF863E]" />
            Course Structure Preview &amp; Publishing Workflow
          </DialogTitle>
          <DialogDescription>
            Inspect the complete module tree, verify pre-publish checks, and control course visibility in the learner portal.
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
                    Edit Curriculum
                  </SecondaryButton>
                )}
              </div>
            </div>

            {/* 5 Counting Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {[
                { label: "Chapters", value: data.totals.chapters },
                { label: "Lessons", value: data.totals.lessons },
                { label: "Quizzes", value: data.totals.quizzes },
                { label: "Assignments", value: data.totals.assignments },
                { label: "Enrolled", value: data.totals.enrolledLearners },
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
                  Pre-Publish Validation Checks
                </p>
                <Badge
                  className={
                    data.validation.readyToPublish
                      ? "bg-emerald-700 text-white"
                      : "bg-amber-600 text-white"
                  }
                >
                  {data.validation.readyToPublish
                    ? "Ready to Publish"
                    : "Action Needed"}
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
                Complete Course Curriculum Tree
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
                          MODULE {ch.order}: {ch.title}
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
                              {q.questionCount} Qs · {q.totalMarks} pts · Pass{" "}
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
                              Due {formatDate(a.dueDate)} · {a.maxScore} pts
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
                          GENERAL COURSE ITEMS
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

            {/* Publishing Workflow Actions Bar */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                Publishing Workflow Actions
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    transitioning !== null || data.course.publishStatus === "draft"
                  }
                  onClick={() => void handleTransition("draft")}
                >
                  Save as Draft
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    transitioning !== null ||
                    data.course.publishStatus === "under_review"
                  }
                  onClick={() => void handleTransition("under_review")}
                  className="gap-1.5"
                >
                  <Send className="h-3.5 w-3.5 text-amber-600" />
                  Submit for Review
                </Button>
                <PrimaryButton
                  type="button"
                  size="sm"
                  disabled={
                    transitioning !== null ||
                    !data.validation.readyToPublish ||
                    data.course.publishStatus === "published"
                  }
                  onClick={() => void handleTransition("published")}
                  className="gap-1.5"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {transitioning === "published"
                    ? "Publishing..."
                    : "Publish Course"}
                </PrimaryButton>
                {data.course.publishStatus === "published" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={transitioning !== null}
                    onClick={() => void handleTransition("unpublished")}
                    className="gap-1.5"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    Unpublish
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    transitioning !== null ||
                    data.course.publishStatus === "archived"
                  }
                  onClick={() => void handleTransition("archived")}
                  className="gap-1.5 text-red-700 border-red-200 hover:bg-red-50"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Archive
                </Button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Draft, under-review, unpublished, and archived courses are hidden from learners. Existing learner progress and submissions are always preserved.
              </p>
            </div>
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
