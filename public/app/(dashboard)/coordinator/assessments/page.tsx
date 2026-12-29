"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileCheck2,
  FileText,
  HelpCircle,
  Layers,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { AssignmentBuilderModal } from "@/features/coordinators/AssignmentBuilderModal";
import { WrittenAnswersMarker, type WrittenAnswer } from "@/features/coordinators/MarkingGuide";
import { QuizBuilderModal } from "@/features/coordinators/QuizBuilderModal";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import {
  subscribeCacheInvalidation,
  subscribeLiveNotifications,
} from "@/lib/realtime/socket-client";
import { useDepartment, useDepartmentDb } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";
import { formatDate, formatDateTime } from "@/lib/utils/formatters";
import { runSoon } from "@/lib/utils/run-soon";
import { StaffPage } from "@/features/coordinators/staff-portal";

interface CohortSummary {
  id: string;
  name: string;
  programName: string;
  chapters: Array<{ id: string; title: string }>;
  lessons?: Array<{ id: string; chapterId?: string | null; title: string }>;
}

interface RubricCriterion {
  criterion: string;
  maxMarks: number;
  description?: string;
}

interface HubQuiz {
  id: string;
  cohortId: string;
  cohortName: string;
  chapterId: string | null;
  chapterTitle: string | null;
  title: string;
  description: string;
  timeLimitMinutes: number | null;
  totalMarks: number;
  passingScore: number;
  maxAttempts: number;
  questionCount: number;
  attemptCount: number;
  pendingManualCount: number;
  createdAt: string;
}

interface HubAssignment {
  id: string;
  cohortId: string;
  cohortName: string;
  chapterId: string | null;
  chapterTitle: string | null;
  title: string;
  description: string;
  assignmentType: string;
  dueDate: string;
  maxScore: number;
  passingScore: number;
  rubric: RubricCriterion[];
  submissionCount: number;
  gradedCount: number;
  pendingGradeCount: number;
  lateCount: number;
  createdAt: string;
}

interface HubSubmission {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  cohortId: string;
  cohortName: string;
  participantId: string;
  learnerName: string;
  learnerEmail: string;
  status: string;
  attemptNumber: number;
  isLate: boolean;
  submittedAt: string | null;
  textResponse: string;
  score: number | null;
  maxScore: number;
  passingScore: number;
  rubric: RubricCriterion[];
  feedback: string;
  feedbackDocumentId: string | null;
  feedbackFileName: string | null;
  rubricScores: Record<string, number>;
  documents: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }>;
  gradedAt: string | null;
}

interface HubQuizAttempt {
  id: string;
  quizId: string;
  quizTitle: string;
  cohortId: string;
  cohortName: string;
  participantId: string;
  learnerName: string;
  learnerEmail: string;
  attemptNumber: number;
  answers: Record<string, unknown>;
  shortAnswerQuestions: WrittenAnswer[];
  autoScore: number;
  score: number;
  maxScore: number;
  percentage: number;
  passingScore: number;
  passed: boolean;
  gradingStatus: string;
  feedback: string;
  submittedAt: string;
  gradedAt: string | null;
}

/** Keeps only the work of the given classes and counts it again. */
function narrowHub(hub: AssessmentsHubResponse, classIds: Set<string>): AssessmentsHubResponse {
  const inClasses = (row: { cohortId: string }) => classIds.has(row.cohortId);
  const quizzes = hub.quizzes.filter(inClasses);
  const assignments = hub.assignments.filter(inClasses);
  const submissions = hub.submissions.filter(inClasses);
  const quizAttempts = hub.quizAttempts.filter(inClasses);
  const toCheck = quizAttempts.filter((a) => a.gradingStatus === "pending_manual").length;
  return {
    stats: {
      totalQuizzes: quizzes.length,
      totalAssignments: assignments.length,
      pendingAssignmentGrades: submissions.filter((s) =>
        ["submitted", "late", "under_review"].includes(s.status)
      ).length,
      pendingQuizGrades: toCheck,
      totalGraded:
        submissions.filter((s) => s.status === "graded").length + quizAttempts.length - toCheck,
      lateSubmissions: submissions.filter((s) => s.isLate).length,
    },
    cohorts: hub.cohorts.filter((c) => classIds.has(c.id)),
    quizzes,
    assignments,
    submissions,
    quizAttempts,
  };
}

interface AssessmentsHubResponse {
  stats: {
    totalQuizzes: number;
    totalAssignments: number;
    pendingAssignmentGrades: number;
    pendingQuizGrades: number;
    totalGraded: number;
    lateSubmissions: number;
  };
  cohorts: CohortSummary[];
  quizzes: HubQuiz[];
  assignments: HubAssignment[];
  submissions: HubSubmission[];
  quizAttempts: HubQuizAttempt[];
}

type PrimaryTab = "submissions" | "quiz_attempts" | "quizzes" | "assignments";
type SubmissionFilter = "pending" | "all" | "late" | "returned" | "graded";
type QuizAttemptFilter = "pending" | "all" | "passed" | "failed";

function formatSubmissionStatus(status: string) {
  switch (status) {
    case "graded":
      return {
        label: "Marked",
        className:
          "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
      };
    case "returned_for_revision":
      return {
        label: "Asked to do it again",
        className:
          "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
      };
    case "late":
      return {
        label: "Sent late",
        className:
          "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800",
      };
    case "under_review":
      return {
        label: "Being checked",
        className:
          "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
      };
    default:
      return {
        label: "Submitted",
        className:
          "bg-orange-50 text-[#C26227] border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800",
      };
  }
}

export default function CoordinatorAssessmentsPage() {
  const searchParams = useSearchParams();
  const user = useDemoStore(getActiveDemoUser);

  const [loadedHub, setHub] = React.useState<AssessmentsHubResponse | null>(null);
  const { id: departmentId } = useDepartment();
  const { cohorts: departmentClasses } = useDepartmentDb();
  const hub = React.useMemo(
    () =>
      loadedHub && departmentId
        ? narrowHub(loadedHub, new Set(departmentClasses.map((c) => c.id)))
        : loadedHub,
    [loadedHub, departmentId, departmentClasses]
  );
  const [loading, setLoading] = React.useState(true);
  const [activeTab, setActiveTab] = React.useState<PrimaryTab>(() => {
    const t = searchParams?.get("tab");
    if (t === "quizzes" || t === "assignments" || t === "quiz_attempts") {
      return t;
    }
    return "submissions";
  });

  React.useEffect(() => runSoon(() => {
    const t = searchParams?.get("tab");
    if (
      t === "submissions" ||
      t === "quiz_attempts" ||
      t === "quizzes" ||
      t === "assignments"
    ) {
      setActiveTab(t);
    }
  }), [searchParams]);
  const [cohortFilter, setCohortFilter] = React.useState<string>("all");
  const [search, setSearch] = React.useState("");
  const [submissionFilter, setSubmissionFilter] =
    React.useState<SubmissionFilter>("pending");
  const [quizAttemptFilter, setQuizAttemptFilter] =
    React.useState<QuizAttemptFilter>("pending");

  // Full Builders
  const [quizModalCohort, setQuizModalCohort] =
    React.useState<CohortSummary | null>(null);
  const [assignmentModalCohort, setAssignmentModalCohort] =
    React.useState<CohortSummary | null>(null);

  // Grade Assignment Submission Dialog
  const [gradingSub, setGradingSub] = React.useState<HubSubmission | null>(null);
  const [gradeScore, setGradeScore] = React.useState("0");
  const [gradeFeedback, setGradeFeedback] = React.useState("");
  const [gradeRubricScores, setGradeRubricScores] = React.useState<
    Record<string, number>
  >({});
  const [feedbackDocId, setFeedbackDocId] = React.useState<string | null>(null);
  const [feedbackDocName, setFeedbackDocName] = React.useState<string | null>(null);
  const [uploadingFeedbackDoc, setUploadingFeedbackDoc] = React.useState(false);
  const [savingSubGrade, setSavingSubGrade] = React.useState(false);

  // Grade Quiz Attempt Dialog
  const [gradingAttempt, setGradingAttempt] =
    React.useState<HubQuizAttempt | null>(null);
  const [attemptScore, setAttemptScore] = React.useState("0");
  const [attemptFeedback, setAttemptFeedback] = React.useState("");
  const [savingAttemptGrade, setSavingAttemptGrade] = React.useState(false);

  // Delete Confirmations
  const [deleteQuizTarget, setDeleteQuizTarget] = React.useState<HubQuiz | null>(
    null
  );
  const [deleteAssignmentTarget, setDeleteAssignmentTarget] =
    React.useState<HubAssignment | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const userId = user?.id;
  const loadHub = React.useCallback(
    async (skipCache = false) => {
      if (!userId) return;
      try {
        const data = await liveCoordinatorApi.getAssessmentsHub<AssessmentsHubResponse>(
          userId,
          skipCache
        );
        setHub(data);
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Could not load the work to mark."
        );
      } finally {
        setLoading(false);
      }
    },
    [userId]
  );

  React.useEffect(() => runSoon(() => {
    setLoading(true);
    void loadHub(true);
  }), [loadHub]);

  React.useEffect(() => {
    const unsubCache = subscribeCacheInvalidation((payload) => {
      if (
        payload.entity === "learning" ||
        payload.entity === "programs" ||
        payload.entity === "all"
      ) {
        void invalidateEntityCache("learning").then(() => loadHub(true));
      }
    });
    const unsubNotif = subscribeLiveNotifications(() => {
      void invalidateEntityCache("learning").then(() => loadHub(true));
    });
    return () => {
      unsubCache();
      unsubNotif();
    };
  }, [loadHub]);

  const cohorts = hub?.cohorts ?? [];
  const selectedCohortObj =
    cohortFilter !== "all"
      ? cohorts.find((c) => c.id === cohortFilter) ?? cohorts[0] ?? null
      : cohorts[0] ?? null;

  const q = search.trim().toLowerCase();

  const filteredSubmissions = React.useMemo(() => {
    const list = hub?.submissions ?? [];
    return list.filter((s) => {
      if (cohortFilter !== "all" && s.cohortId !== cohortFilter) return false;
      if (submissionFilter === "pending") {
        if (!["submitted", "late", "under_review"].includes(s.status)) return false;
      } else if (submissionFilter === "late") {
        if (!s.isLate) return false;
      } else if (submissionFilter === "returned") {
        if (s.status !== "returned_for_revision") return false;
      } else if (submissionFilter === "graded") {
        if (s.status !== "graded") return false;
      }
      if (q) {
        const hay =
          `${s.learnerName} ${s.learnerEmail} ${s.assignmentTitle} ${s.cohortName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [hub?.submissions, cohortFilter, submissionFilter, q]);

  const filteredQuizAttempts = React.useMemo(() => {
    const list = hub?.quizAttempts ?? [];
    return list.filter((a) => {
      if (cohortFilter !== "all" && a.cohortId !== cohortFilter) return false;
      if (quizAttemptFilter === "pending") {
        if (a.gradingStatus !== "pending_manual") return false;
      } else if (quizAttemptFilter === "passed") {
        if (!a.passed) return false;
      } else if (quizAttemptFilter === "failed") {
        if (a.passed || a.gradingStatus === "pending_manual") return false;
      }
      if (q) {
        const hay =
          `${a.learnerName} ${a.learnerEmail} ${a.quizTitle} ${a.cohortName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [hub?.quizAttempts, cohortFilter, quizAttemptFilter, q]);

  const filteredQuizzes = React.useMemo(() => {
    const list = hub?.quizzes ?? [];
    return list.filter((item) => {
      if (cohortFilter !== "all" && item.cohortId !== cohortFilter) return false;
      if (q) {
        const hay =
          `${item.title} ${item.cohortName} ${item.chapterTitle ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [hub?.quizzes, cohortFilter, q]);

  const filteredAssignments = React.useMemo(() => {
    const list = hub?.assignments ?? [];
    return list.filter((item) => {
      if (cohortFilter !== "all" && item.cohortId !== cohortFilter) return false;
      if (q) {
        const hay =
          `${item.title} ${item.cohortName} ${item.chapterTitle ?? ""} ${item.assignmentType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [hub?.assignments, cohortFilter, q]);

  const openSubmissionGrader = (sub: HubSubmission) => {
    setGradingSub(sub);
    setGradeScore(String(sub.score ?? 0));
    setGradeFeedback(sub.feedback ?? "");
    setGradeRubricScores(sub.rubricScores ?? {});
    setFeedbackDocId(sub.feedbackDocumentId ?? null);
    setFeedbackDocName(sub.feedbackFileName ?? null);
  };

  const handleRubricChange = (criterion: string, rawVal: string) => {
    const num = Math.max(0, Number(rawVal) || 0);
    setGradeRubricScores((prev) => {
      const next = { ...prev, [criterion]: num };
      const sum = Object.values(next).reduce((acc, v) => acc + v, 0);
      setGradeScore(String(sum));
      return next;
    });
  };

  const handleDownloadDocument = async (docId: string) => {
    try {
      const res = await liveCoordinatorApi.getDocumentDownloadUrl(docId);
      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not download file."
      );
    }
  };

  const handleUploadFeedbackFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFeedbackDoc(true);
    try {
      const presigned = await liveCoordinatorApi.presignMediaUpload({
        purpose: "document",
        fileName: file.name,
        mimeType: file.type || "application/pdf",
        sizeBytes: file.size,
        category: "assignment_feedback",
      });
      await fetch(presigned.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/pdf" },
        body: file,
      });
      await liveCoordinatorApi.confirmMediaUpload({
        purpose: "document",
        recordId: presigned.recordId,
      });
      setFeedbackDocId(presigned.recordId);
      setFeedbackDocName(file.name);
      toast.success(`"${file.name}" is added.`);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Could not add the file."
      );
    } finally {
      setUploadingFeedbackDoc(false);
      e.target.value = "";
    }
  };

  const submitAssignmentGrade = async (
    status: "graded" | "returned_for_revision"
  ) => {
    if (!gradingSub) return;
    const scoreNum = Number(gradeScore);
    if (
      !Number.isFinite(scoreNum) ||
      scoreNum < 0 ||
      scoreNum > gradingSub.maxScore
    ) {
      toast.error(`The marks must be between 0 and ${gradingSub.maxScore}.`);
      return;
    }
    setSavingSubGrade(true);
    try {
      await liveCoordinatorApi.gradeSubmission(gradingSub.id, {
        score: Math.round(scoreNum),
        ...(gradeFeedback.trim() ? { feedback: gradeFeedback.trim() } : {}),
        ...(feedbackDocId ? { feedbackDocumentId: feedbackDocId } : {}),
        ...(Object.keys(gradeRubricScores).length > 0
          ? { rubricScores: gradeRubricScores }
          : {}),
        status,
      });
      toast.success(
        status === "graded"
          ? `The marks for ${gradingSub.learnerName} are saved.`
          : `${gradingSub.learnerName} is asked to do it again.`
      );
      setGradingSub(null);
      await invalidateEntityCache("learning");
      await loadHub(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the marks.");
    } finally {
      setSavingSubGrade(false);
    }
  };

  const openQuizAttemptGrader = (att: HubQuizAttempt) => {
    setGradingAttempt(att);
    setAttemptScore(String(att.score));
    setAttemptFeedback(att.feedback ?? "");
  };

  const submitQuizAttemptGrade = async () => {
    if (!gradingAttempt) return;
    const scoreNum = Number(attemptScore);
    if (
      !Number.isFinite(scoreNum) ||
      scoreNum < 0 ||
      scoreNum > gradingAttempt.maxScore
    ) {
      toast.error(`The marks must be between 0 and ${gradingAttempt.maxScore}.`);
      return;
    }
    setSavingAttemptGrade(true);
    try {
      await liveCoordinatorApi.gradeQuizAttempt(gradingAttempt.id, {
        score: Math.round(scoreNum),
        ...(attemptFeedback.trim() ? { feedback: attemptFeedback.trim() } : {}),
      });
      toast.success(
        `The marks for ${gradingAttempt.learnerName} are saved.`
      );
      setGradingAttempt(null);
      await invalidateEntityCache("learning");
      await loadHub(true);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save the marks."
      );
    } finally {
      setSavingAttemptGrade(false);
    }
  };

  const handleDeleteQuiz = async () => {
    if (!deleteQuizTarget) return;
    setDeleting(true);
    try {
      await liveCoordinatorApi.deleteQuiz(deleteQuizTarget.id);
      toast.success(`Deleted quiz "${deleteQuizTarget.title}".`);
      setDeleteQuizTarget(null);
      await invalidateEntityCache("learning");
      await loadHub(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete quiz.");
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAssignment = async () => {
    if (!deleteAssignmentTarget) return;
    setDeleting(true);
    try {
      await liveCoordinatorApi.deleteAssignment(deleteAssignmentTarget.id);
      toast.success(`Deleted assignment "${deleteAssignmentTarget.title}".`);
      setDeleteAssignmentTarget(null);
      await invalidateEntityCache("learning");
      await loadHub(true);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not delete assignment."
      );
    } finally {
      setDeleting(false);
    }
  };

  const openBuilderForCohort = (
    type: "quiz" | "assignment",
    cohortId?: string
  ) => {
    const target = cohortId
      ? cohorts.find((c) => c.id === cohortId) ?? null
      : selectedCohortObj;
    if (!target) {
      toast.error("Make a class first, then add quizzes and assignments.");
      return;
    }
    if (type === "quiz") {
      setQuizModalCohort(target);
    } else {
      setAssignmentModalCohort(target);
    }
  };

  const stats = hub?.stats ?? {
    totalQuizzes: 0,
    totalAssignments: 0,
    pendingAssignmentGrades: 0,
    pendingQuizGrades: 0,
    totalGraded: 0,
    lateSubmissions: 0,
  };

  return (
    <StaffPage title="Quizzes and marking">
        <div className="space-y-6">
          {/* Page Header */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold text-[#14265B] dark:text-slate-100">
                Quizzes and marking
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Mark the work students sent, and change quizzes and assignments.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SecondaryButton
                type="button"
                size="sm"
                onClick={() => openBuilderForCohort("quiz")}
                disabled={cohorts.length === 0}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Make or change quizzes
              </SecondaryButton>
              <PrimaryButton
                type="button"
                size="sm"
                onClick={() => openBuilderForCohort("assignment")}
                disabled={cohorts.length === 0}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Make or change assignments
              </PrimaryButton>
            </div>
          </div>

          {/* 6 Counting-Number KPI Cards */}
          {loading && !hub ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Card key={idx} className="border-slate-200 dark:border-slate-800">
                  <CardContent className="p-5 space-y-3">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-8 w-16" />
                    <Skeleton className="h-3 w-24" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
              {[
                {
                  label: "Assignments to mark",
                  value: stats.pendingAssignmentGrades,
                  helper: "Waiting for marks",
                  icon: Clock,
                  accent: "text-[#EF863E]",
                },
                {
                  label: "Quizzes to mark",
                  value: stats.pendingQuizGrades,
                  helper: "Written answers",
                  icon: HelpCircle,
                  accent: "text-amber-600 dark:text-amber-400",
                },
                {
                  label: "Quizzes",
                  value: stats.totalQuizzes,
                  helper: "In all courses",
                  icon: ClipboardCheck,
                  accent: "text-[#14265B] dark:text-blue-300",
                },
                {
                  label: "Assignments",
                  value: stats.totalAssignments,
                  helper: "In all courses",
                  icon: FileCheck2,
                  accent: "text-[#14265B] dark:text-blue-300",
                },
                {
                  label: "Marked",
                  value: stats.totalGraded,
                  helper: "Work already marked",
                  icon: CheckCircle2,
                  accent: "text-emerald-600 dark:text-emerald-400",
                },
                {
                  label: "Sent late",
                  value: stats.lateSubmissions,
                  helper: "Sent after the last day",
                  icon: AlertTriangle,
                  accent: "text-red-600 dark:text-red-400",
                },
              ].map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <Card
                    key={kpi.label}
                    className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  >
                    <CardContent className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {kpi.label}
                        </p>
                        <Icon className={cn("h-4 w-4 shrink-0", kpi.accent)} />
                      </div>
                      <p className="text-2xl font-bold text-[#14265B] dark:text-slate-100">
                        {kpi.value}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {kpi.helper}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

      {/* Filter & Search Bar */}
      <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <CardContent className="p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {
                  key: "submissions",
                  label: "Assignments to mark",
                  count: stats.pendingAssignmentGrades,
                },
                {
                  key: "quiz_attempts",
                  label: "Quiz answers",
                  count: stats.pendingQuizGrades,
                },
                {
                  key: "quizzes",
                  label: "All Quizzes",
                  count: stats.totalQuizzes,
                },
                {
                  key: "assignments",
                  label: "All Assignments",
                  count: stats.totalAssignments,
                },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors border",
                    active
                      ? "bg-[#14265B] text-white border-[#14265B]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 dark:bg-slate-800/60 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-800"
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-semibold",
                      active
                        ? "bg-[#EF863E] text-white"
                        : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 lg:w-auto">
            <div className="w-full sm:w-56">
              <Select value={cohortFilter} onValueChange={setCohortFilter}>
                <SelectTrigger className="bg-white dark:bg-slate-950">
                  <SelectValue placeholder="All courses and classes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All courses and classes</SelectItem>
                  {cohorts.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by student or course"
                className="pl-9 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Content Area */}
      {loading && !hub ? (
        <Card className="border-slate-200 dark:border-slate-800">
          <CardContent className="p-6 space-y-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4"
              >
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-72" />
                </div>
                <Skeleton className="h-9 w-28" />
              </div>
            ))}
          </CardContent>
        </Card>
      ) : activeTab === "submissions" ? (
        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <CardContent className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: "pending", label: "To mark" },
                    { key: "all", label: "All work" },
                    { key: "late", label: "Late" },
                    { key: "returned", label: "Asked to do it again" },
                    { key: "graded", label: "Marked" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setSubmissionFilter(f.key)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium border transition-colors",
                      submissionFilter === f.key
                        ? "bg-[#EF863E] text-white border-[#EF863E]"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Showing {filteredSubmissions.length} piece of work
                {filteredSubmissions.length === 1 ? "" : "s"}
              </p>
            </div>

            {filteredSubmissions.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-12 px-4 text-center">
                <FileCheck2 className="h-10 w-10 text-slate-300 dark:text-slate-600 mb-3" />
                <p className="font-semibold text-[#14265B] dark:text-slate-100">
                  Nothing here
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                  {submissionFilter === "pending"
                    ? "You marked everything."
                    : "Work that students send shows here."}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredSubmissions.map((sub) => {
                  const statusMeta = formatSubmissionStatus(sub.status);
                  return (
                    <div
                      key={sub.id}
                      className="flex flex-col gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 lg:flex-row lg:items-center lg:justify-between"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#14265B] dark:text-slate-100">
                            {sub.learnerName}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            ({sub.learnerEmail})
                          </span>
                          <Badge
                            variant="outline"
                            className={statusMeta.className}
                          >
                            {statusMeta.label}
                          </Badge>
                          {sub.isLate && sub.status !== "late" && (
                            <Badge
                              variant="outline"
                              className="bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800"
                            >
                              Late
                            </Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1 font-medium text-[#14265B] dark:text-slate-200">
                            <FileText className="h-3.5 w-3.5 text-[#EF863E]" />
                            {sub.assignmentTitle}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                            {sub.cohortName}
                          </span>
                          <span>Try {sub.attemptNumber}</span>
                          {sub.submittedAt && (
                            <span>
                              Submitted {formatDateTime(sub.submittedAt)}
                            </span>
                          )}
                          {sub.documents.length > 0 && (
                            <span>
                              {sub.documents.length} file
                              {sub.documents.length === 1 ? "" : "s"} attached
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        {sub.score !== null && (
                          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-right">
                            <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              Score
                            </p>
                            <p className="text-sm font-bold text-[#14265B] dark:text-slate-100">
                              {sub.score} / {sub.maxScore}
                            </p>
                          </div>
                        )}
                        <PrimaryButton
                          type="button"
                          size="sm"
                          onClick={() => openSubmissionGrader(sub)}
                          className="gap-1.5"
                        >
                          <ClipboardCheck className="h-4 w-4" />
                          {sub.status === "graded"
                            ? "Change the mark"
                            : "Mark it"}
                        </PrimaryButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      ) : activeTab === "quiz_attempts" ? (
        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <CardContent className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: "pending", label: "To mark" },
                    { key: "all", label: "All answers" },
                    { key: "passed", label: "Passed" },
                    { key: "failed", label: "Not passed" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setQuizAttemptFilter(f.key)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium border transition-colors",
                      quizAttemptFilter === f.key
                        ? "bg-[#EF863E] text-white border-[#EF863E]"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Showing {filteredQuizAttempts.length} try
                {filteredQuizAttempts.length === 1 ? "" : "s"}
              </p>
            </div>

            {filteredQuizAttempts.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-12 px-4 text-center">
                <Award className="h-10 w-10 text-slate-300 dark:text-slate-600 mb-3" />
                <p className="font-semibold text-[#14265B] dark:text-slate-100">
                  Nothing here
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                  {quizAttemptFilter === "pending"
                    ? "No written answers are waiting for marks."
                    : "Quiz answers from students show here."}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredQuizAttempts.map((att) => {
                  const isPending = att.gradingStatus === "pending_manual";
                  return (
                    <div
                      key={att.id}
                      className="flex flex-col gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 lg:flex-row lg:items-center lg:justify-between"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#14265B] dark:text-slate-100">
                            {att.learnerName}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            ({att.learnerEmail})
                          </span>
                          {isPending ? (
                            <Badge
                              variant="outline"
                              className="bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                            >
                              To mark
                            </Badge>
                          ) : att.passed ? (
                            <Badge
                              variant="outline"
                              className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                            >
                              <CheckCircle2 className="mr-1 h-3 w-3" />
                              Passed
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800"
                            >
                              <XCircle className="mr-1 h-3 w-3" />
                              Not passed
                            </Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1 font-medium text-[#14265B] dark:text-slate-200">
                            <ClipboardCheck className="h-3.5 w-3.5 text-[#EF863E]" />
                            {att.quizTitle}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                            {att.cohortName}
                          </span>
                          <span>Try {att.attemptNumber}</span>
                          <span>Submitted {formatDateTime(att.submittedAt)}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-right">
                          <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Score ({att.percentage}%)
                          </p>
                          <p className="text-sm font-bold text-[#14265B] dark:text-slate-100">
                            {att.score} / {att.maxScore}
                          </p>
                        </div>
                        <PrimaryButton
                          type="button"
                          size="sm"
                          onClick={() => openQuizAttemptGrader(att)}
                          className="gap-1.5"
                        >
                          <Award className="h-4 w-4" />
                          {isPending ? "Mark it" : "Look or change"}
                        </PrimaryButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      ) : activeTab === "quizzes" ? (
        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <CardContent className="p-5 space-y-4">
            {filteredQuizzes.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-12 px-4 text-center">
                <ClipboardCheck className="h-10 w-10 text-slate-300 dark:text-slate-600 mb-3" />
                <p className="font-semibold text-[#14265B] dark:text-slate-100">
                  No quizzes found
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                  Press Make or change quizzes to make the first one.
                </p>
                {cohorts.length > 0 && (
                  <PrimaryButton
                    type="button"
                    size="sm"
                    onClick={() => openBuilderForCohort("quiz")}
                    className="mt-4"
                  >
                    Create Quiz
                  </PrimaryButton>
                )}
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredQuizzes.map((quiz) => (
                  <div
                    key={quiz.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-semibold text-[#14265B] dark:text-slate-100">
                            {quiz.title}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {quiz.cohortName}
                            {quiz.chapterTitle ? ` · ${quiz.chapterTitle}` : ""}
                          </p>
                        </div>
                        {quiz.pendingManualCount > 0 && (
                          <Badge
                            variant="outline"
                            className="bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 shrink-0"
                          >
                            {quiz.pendingManualCount} pending
                          </Badge>
                        )}
                      </div>
                      {quiz.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                          {quiz.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300 pt-1">
                        <span className="inline-flex items-center gap-1">
                          <Layers className="h-3.5 w-3.5 text-[#EF863E]" />
                          {quiz.questionCount} questions
                        </span>
                        <span>{quiz.totalMarks} marks</span>
                        <span>Pass mark: {quiz.passingScore}%</span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-slate-400" />
                          {quiz.attemptCount} tries
                        </span>
                        {quiz.timeLimitMinutes && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            {quiz.timeLimitMinutes} minutes
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                      <SecondaryButton
                        type="button"
                        size="sm"
                        onClick={() => openBuilderForCohort("quiz", quiz.cohortId)}
                      >
                        Change this quiz
                      </SecondaryButton>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteQuizTarget(quiz)}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <CardContent className="p-5 space-y-4">
            {filteredAssignments.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-12 px-4 text-center">
                <FileCheck2 className="h-10 w-10 text-slate-300 dark:text-slate-600 mb-3" />
                <p className="font-semibold text-[#14265B] dark:text-slate-100">
                  No assignments found
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                  Press Make or change assignments to make the first one.
                </p>
                {cohorts.length > 0 && (
                  <PrimaryButton
                    type="button"
                    size="sm"
                    onClick={() => openBuilderForCohort("assignment")}
                    className="mt-4"
                  >
                    Create Assignment
                  </PrimaryButton>
                )}
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredAssignments.map((assign) => (
                  <div
                    key={assign.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-semibold text-[#14265B] dark:text-slate-100">
                            {assign.title}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {assign.cohortName}
                            {assign.chapterTitle
                              ? ` · ${assign.chapterTitle}`
                              : ""}
                          </p>
                        </div>
                        {assign.pendingGradeCount > 0 && (
                          <Badge
                            variant="outline"
                            className="bg-orange-50 text-[#C26227] border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800 shrink-0"
                          >
                            {assign.pendingGradeCount} to mark
                          </Badge>
                        )}
                      </div>
                      {assign.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                          {assign.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300 pt-1">
                        <span className="capitalize">
                          {(assign.assignmentType || "written").replace(/_/g, " ")}
                        </span>
                        <span>Out of {assign.maxScore} marks</span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-slate-400" />
                          {assign.submissionCount} sent ({assign.gradedCount}{" "}
                          marked)
                        </span>
                        {assign.dueDate && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                            Due {formatDate(assign.dueDate)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                      <SecondaryButton
                        type="button"
                        size="sm"
                        onClick={() =>
                          openBuilderForCohort("assignment", assign.cohortId)
                        }
                      >
                        Change this assignment
                      </SecondaryButton>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteAssignmentTarget(assign)}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Grade Assignment Submission Dialog */}
      <Dialog
        open={Boolean(gradingSub)}
        onOpenChange={(open) => {
          if (!open) setGradingSub(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-[#14265B] dark:text-slate-100">
              Mark this assignment
            </DialogTitle>
            <DialogDescription>
              {gradingSub
                ? `${gradingSub.learnerName} · ${gradingSub.assignmentTitle} (${gradingSub.cohortName})`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {gradingSub && (
            <div className="space-y-4">
              {/* Learner Submission Content */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Try {gradingSub.attemptNumber}</span>
                  {gradingSub.submittedAt && (
                    <span>Submitted {formatDateTime(gradingSub.submittedAt)}</span>
                  )}
                </div>
                {gradingSub.textResponse ? (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                      The student&apos;s answer
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                      {gradingSub.textResponse}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs italic text-slate-500 dark:text-slate-400">
                    The student wrote no text.
                  </p>
                )}

                {gradingSub.documents.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Files the student sent
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {gradingSub.documents.map((doc) => (
                        <Button
                          key={doc.id}
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownloadDocument(doc.id)}
                          className="gap-1.5 text-xs"
                        >
                          <Download className="h-3.5 w-3.5 text-[#EF863E]" />
                          {doc.fileName}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Rubric Scoring */}
              {gradingSub.rubric.length > 0 && (
                <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#14265B] dark:text-slate-200">
                    Marking guide
                  </p>
                  <div className="space-y-2">
                    {gradingSub.rubric.map((r, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                            {r.criterion}
                          </p>
                          {r.description && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {r.description}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Input
                            type="number"
                            min={0}
                            max={r.maxMarks}
                            value={gradeRubricScores[r.criterion] ?? 0}
                            onChange={(e) =>
                              handleRubricChange(r.criterion, e.target.value)
                            }
                            className="w-20 text-right"
                          />
                          <span className="text-xs text-slate-500">
                            / {r.maxMarks}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Total Score & Feedback */}
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="hub-sub-score"
                  label={`Marks (0 to ${gradingSub.maxScore})`}
                >
                  <Input
                    id="hub-sub-score"
                    type="number"
                    min={0}
                    max={gradingSub.maxScore}
                    value={gradeScore}
                    onChange={(e) => setGradeScore(e.target.value)}
                  />
                </FormField>

                <FormField
                  id="hub-sub-feedback-doc"
                  label="File for the student (you can leave this empty)"
                >
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="hub-sub-feedback-doc"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#EF863E]" />
                      {uploadingFeedbackDoc ? "Uploading..." : "Add a file"}
                    </label>
                    <input
                      id="hub-sub-feedback-doc"
                      type="file"
                      className="hidden"
                      onChange={handleUploadFeedbackFile}
                      disabled={uploadingFeedbackDoc}
                    />
                    {feedbackDocName && (
                      <span className="text-xs text-emerald-700 dark:text-emerald-300 truncate max-w-[160px]">
                        {feedbackDocName}
                      </span>
                    )}
                  </div>
                </FormField>
              </div>

              <FormField id="hub-sub-feedback" label="Your comment">
                <Textarea
                  id="hub-sub-feedback"
                  rows={3}
                  value={gradeFeedback}
                  onChange={(e) => setGradeFeedback(e.target.value)}
                  placeholder="Say what was good and what to do better"
                />
              </FormField>
            </div>
          )}

          <DialogFooter className="flex flex-wrap gap-2">
            <SecondaryButton
              type="button"
              disabled={savingSubGrade}
              onClick={() => submitAssignmentGrade("returned_for_revision")}
              className="gap-1.5"
            >
              <RotateCcw className="h-4 w-4" />
              Ask to do it again
            </SecondaryButton>
            <PrimaryButton
              type="button"
              disabled={savingSubGrade}
              onClick={() => submitAssignmentGrade("graded")}
              className="gap-1.5"
            >
              <Save className="h-4 w-4" />
              {savingSubGrade ? "Saving..." : "Save the marks"}
            </PrimaryButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Grade Quiz Attempt Dialog */}
      <Dialog
        open={Boolean(gradingAttempt)}
        onOpenChange={(open) => {
          if (!open) setGradingAttempt(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-[#14265B] dark:text-slate-100">
              Mark this quiz
            </DialogTitle>
            <DialogDescription>
              {gradingAttempt
                ? `${gradingAttempt.learnerName} · ${gradingAttempt.quizTitle} (${gradingAttempt.cohortName})`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {gradingAttempt && (
            <div className="space-y-4">
              <WrittenAnswersMarker
                key={gradingAttempt.id}
                questions={gradingAttempt.shortAnswerQuestions}
                answers={gradingAttempt.answers}
                autoScore={gradingAttempt.autoScore}
                onTotal={(total) => setAttemptScore(String(Math.round(total)))}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="hub-quiz-score"
                  label={`Marks (0 to ${gradingAttempt.maxScore})`}
                >
                  <Input
                    id="hub-quiz-score"
                    type="number"
                    min={0}
                    max={gradingAttempt.maxScore}
                    value={attemptScore}
                    onChange={(e) => setAttemptScore(e.target.value)}
                  />
                </FormField>
                <div className="flex flex-col justify-end pb-1">
                  {(() => {
                    const num = Math.max(
                      0,
                      Math.min(gradingAttempt.maxScore, Number(attemptScore) || 0)
                    );
                    const pct =
                      gradingAttempt.maxScore > 0
                        ? Math.round((num / gradingAttempt.maxScore) * 100)
                        : 0;
                    const willPass = pct >= gradingAttempt.passingScore;
                    return (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">
                          Result:{" "}
                        </span>
                        <span
                          className={cn(
                            "font-semibold",
                            willPass
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-red-600 dark:text-red-400"
                          )}
                        >
                          {pct}% ({willPass ? "Pass" : "Not passed"} · needs{" "}
                          {gradingAttempt.passingScore}%)
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>

              <FormField id="hub-quiz-feedback" label="Comment for the student">
                <Textarea
                  id="hub-quiz-feedback"
                  rows={3}
                  value={attemptFeedback}
                  onChange={(e) => setAttemptFeedback(e.target.value)}
                  placeholder="You can leave this empty"
                />
              </FormField>
            </div>
          )}

          <DialogFooter>
            <SecondaryButton
              type="button"
              onClick={() => setGradingAttempt(null)}
            >
              Cancel
            </SecondaryButton>
            <PrimaryButton
              type="button"
              disabled={savingAttemptGrade}
              onClick={submitQuizAttemptGrade}
              className="gap-1.5"
            >
              <Save className="h-4 w-4" />
              {savingAttemptGrade ? "Saving..." : "Save the marks"}
            </PrimaryButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Full Reusable Quiz Builder Modal */}
      <QuizBuilderModal
        open={Boolean(quizModalCohort)}
        onOpenChange={(open) => {
          if (!open) setQuizModalCohort(null);
        }}
        cohort={
          quizModalCohort
            ? { id: quizModalCohort.id, name: quizModalCohort.name }
            : null
        }
        chapters={quizModalCohort?.chapters ?? []}
        lessons={quizModalCohort?.lessons ?? []}
        onChanged={async () => {
          await invalidateEntityCache("learning");
          await loadHub(true);
        }}
      />

      {/* Full Reusable Assignment Builder Modal */}
      <AssignmentBuilderModal
        open={Boolean(assignmentModalCohort)}
        onOpenChange={(open) => {
          if (!open) setAssignmentModalCohort(null);
        }}
        cohort={
          assignmentModalCohort
            ? { id: assignmentModalCohort.id, name: assignmentModalCohort.name }
            : null
        }
        chapters={assignmentModalCohort?.chapters ?? []}
        lessons={assignmentModalCohort?.lessons ?? []}
        onChanged={async () => {
          await invalidateEntityCache("learning");
          await loadHub(true);
        }}
      />

      {/* Delete Quiz Confirmation */}
      <Dialog
        open={Boolean(deleteQuizTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteQuizTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#14265B] dark:text-slate-100">
              Delete Quiz
            </DialogTitle>
            <DialogDescription>
              Delete &ldquo;{deleteQuizTarget?.title ?? ""}&rdquo; and all the answers students gave? This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <SecondaryButton
              type="button"
              onClick={() => setDeleteQuizTarget(null)}
            >
              Cancel
            </SecondaryButton>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={handleDeleteQuiz}
            >
              {deleting ? "Deleting..." : "Delete Quiz"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Assignment Confirmation */}
      <Dialog
        open={Boolean(deleteAssignmentTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteAssignmentTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#14265B] dark:text-slate-100">
              Delete Assignment
            </DialogTitle>
            <DialogDescription>
              Delete &ldquo;{deleteAssignmentTarget?.title ?? ""}&rdquo; and all the work students sent? This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <SecondaryButton
              type="button"
              onClick={() => setDeleteAssignmentTarget(null)}
            >
              Cancel
            </SecondaryButton>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={handleDeleteAssignment}
            >
              {deleting ? "Deleting..." : "Delete Assignment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
        </div>
      </StaffPage>
  );
}
