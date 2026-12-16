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
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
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
import { QuizBuilderModal } from "@/features/coordinators/QuizBuilderModal";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import {
  subscribeCacheInvalidation,
  subscribeLiveNotifications,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";
import { formatDate, formatDateTime } from "@/lib/utils/formatters";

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
  shortAnswerQuestions: Array<{
    id: string;
    prompt: string;
    marks: number;
  }>;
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
        label: "Graded",
        className:
          "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
      };
    case "returned_for_revision":
      return {
        label: "Revision Requested",
        className:
          "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
      };
    case "late":
      return {
        label: "Submitted Late",
        className:
          "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800",
      };
    case "under_review":
      return {
        label: "Under Review",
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

  const [hub, setHub] = React.useState<AssessmentsHubResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [activeTab, setActiveTab] = React.useState<PrimaryTab>(() => {
    const t = searchParams?.get("tab");
    if (t === "quizzes" || t === "assignments" || t === "quiz_attempts") {
      return t;
    }
    return "submissions";
  });

  React.useEffect(() => {
    const t = searchParams?.get("tab");
    if (
      t === "submissions" ||
      t === "quiz_attempts" ||
      t === "quizzes" ||
      t === "assignments"
    ) {
      setActiveTab(t);
    }
  }, [searchParams]);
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

  const loadHub = React.useCallback(
    async (skipCache = false) => {
      if (!user?.id) return;
      try {
        const data = await liveCoordinatorApi.getAssessmentsHub<AssessmentsHubResponse>(
          user.id,
          skipCache
        );
        setHub(data);
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Could not load assessments and grading queue."
        );
      } finally {
        setLoading(false);
      }
    },
    [user?.id]
  );

  React.useEffect(() => {
    setLoading(true);
    void loadHub(false);
  }, [loadHub]);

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
      toast.success(`Feedback document "${file.name}" attached.`);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Could not upload feedback document."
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
      toast.error(`Score must be between 0 and ${gradingSub.maxScore}.`);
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
          ? `Approved and graded ${gradingSub.learnerName}'s submission.`
          : `Returned ${gradingSub.learnerName}'s submission for revision.`
      );
      setGradingSub(null);
      await invalidateEntityCache("learning");
      await loadHub(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save grade.");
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
      toast.error(`Score must be between 0 and ${gradingAttempt.maxScore}.`);
      return;
    }
    setSavingAttemptGrade(true);
    try {
      await liveCoordinatorApi.gradeQuizAttempt(gradingAttempt.id, {
        score: Math.round(scoreNum),
        ...(attemptFeedback.trim() ? { feedback: attemptFeedback.trim() } : {}),
      });
      toast.success(
        `Saved quiz grade for ${gradingAttempt.learnerName}.`
      );
      setGradingAttempt(null);
      await invalidateEntityCache("learning");
      await loadHub(true);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save quiz grade."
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
      toast.error("Create a course cohort first before adding assessments.");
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
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Assessments & Grading">
        <div className="space-y-6">
          {/* Page Header */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold text-[#14265B] dark:text-slate-100">
                Assessments &amp; Grading
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Grade pending learner assignment submissions and short-answer quizzes, and control all course assessments in one place.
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
                Manage Quizzes
              </SecondaryButton>
              <PrimaryButton
                type="button"
                size="sm"
                onClick={() => openBuilderForCohort("assignment")}
                disabled={cohorts.length === 0}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Manage Assignments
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
                  label: "Pending Assignments",
                  value: stats.pendingAssignmentGrades,
                  helper: "Awaiting grading",
                  icon: Clock,
                  accent: "text-[#EF863E]",
                },
                {
                  label: "Pending Quiz Grading",
                  value: stats.pendingQuizGrades,
                  helper: "Short-answer reviews",
                  icon: HelpCircle,
                  accent: "text-amber-600 dark:text-amber-400",
                },
                {
                  label: "Total Quizzes",
                  value: stats.totalQuizzes,
                  helper: "Across all courses",
                  icon: ClipboardCheck,
                  accent: "text-[#14265B] dark:text-blue-300",
                },
                {
                  label: "Total Assignments",
                  value: stats.totalAssignments,
                  helper: "Across all courses",
                  icon: FileCheck2,
                  accent: "text-[#14265B] dark:text-blue-300",
                },
                {
                  label: "Total Graded",
                  value: stats.totalGraded,
                  helper: "Completed reviews",
                  icon: CheckCircle2,
                  accent: "text-emerald-600 dark:text-emerald-400",
                },
                {
                  label: "Late Submissions",
                  value: stats.lateSubmissions,
                  helper: "Submitted past due",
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
                  label: "Assignment Grading",
                  count: stats.pendingAssignmentGrades,
                },
                {
                  key: "quiz_attempts",
                  label: "Quiz Attempts",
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
                  <SelectValue placeholder="All Courses / Cohorts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Courses / Cohorts</SelectItem>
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
                placeholder="Search learner, course, title..."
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
                    { key: "pending", label: "Needs Grading" },
                    { key: "all", label: "All Submissions" },
                    { key: "late", label: "Late" },
                    { key: "returned", label: "Revision Requested" },
                    { key: "graded", label: "Graded" },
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
                Showing {filteredSubmissions.length} submission
                {filteredSubmissions.length === 1 ? "" : "s"}
              </p>
            </div>

            {filteredSubmissions.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-12 px-4 text-center">
                <FileCheck2 className="h-10 w-10 text-slate-300 dark:text-slate-600 mb-3" />
                <p className="font-semibold text-[#14265B] dark:text-slate-100">
                  No assignment submissions match this filter
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                  {submissionFilter === "pending"
                    ? "All learner assignment submissions have been graded."
                    : "When learners submit assignments, they will appear here for grading."}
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
                          <span>Attempt #{sub.attemptNumber}</span>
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
                            ? "Update Grade"
                            : "Assess & Grade"}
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
                    { key: "pending", label: "Needs Manual Grading" },
                    { key: "all", label: "All Attempts" },
                    { key: "passed", label: "Passed" },
                    { key: "failed", label: "Failed" },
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
                Showing {filteredQuizAttempts.length} attempt
                {filteredQuizAttempts.length === 1 ? "" : "s"}
              </p>
            </div>

            {filteredQuizAttempts.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-12 px-4 text-center">
                <Award className="h-10 w-10 text-slate-300 dark:text-slate-600 mb-3" />
                <p className="font-semibold text-[#14265B] dark:text-slate-100">
                  No quiz attempts match this filter
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                  {quizAttemptFilter === "pending"
                    ? "There are no short-answer quiz attempts awaiting manual grading."
                    : "Learner quiz attempts across your courses will appear here."}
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
                              Needs Manual Grading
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
                              Failed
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
                          <span>Attempt #{att.attemptNumber}</span>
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
                          {isPending ? "Grade Attempt" : "Review / Edit"}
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
                  Create your first quiz using the Manage Quizzes button above.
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
                        <span>Pass: {quiz.passingScore}%</span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-slate-400" />
                          {quiz.attemptCount} attempts
                        </span>
                        {quiz.timeLimitMinutes && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            {quiz.timeLimitMinutes} min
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
                        Open Quiz Builder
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
                  Create your first course assignment using the Manage Assignments button above.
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
                            {assign.pendingGradeCount} to grade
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
                        <span>Max: {assign.maxScore} pts</span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-slate-400" />
                          {assign.submissionCount} submitted ({assign.gradedCount}{" "}
                          graded)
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
                        Open Assignment Builder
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
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-[#14265B] dark:text-slate-100">
              Grade Assignment Submission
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
                  <span>Attempt #{gradingSub.attemptNumber}</span>
                  {gradingSub.submittedAt && (
                    <span>Submitted {formatDateTime(gradingSub.submittedAt)}</span>
                  )}
                </div>
                {gradingSub.textResponse ? (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                      Learner Response
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                      {gradingSub.textResponse}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs italic text-slate-500 dark:text-slate-400">
                    No written text response provided.
                  </p>
                )}

                {gradingSub.documents.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Attached Files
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
                    Grading Rubric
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
                  label={`Total Score (0 - ${gradingSub.maxScore})`}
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
                  label="Feedback Document (Optional)"
                >
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="hub-sub-feedback-doc"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#EF863E]" />
                      {uploadingFeedbackDoc ? "Uploading..." : "Attach File"}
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

              <FormField id="hub-sub-feedback" label="Assessor Feedback">
                <Textarea
                  id="hub-sub-feedback"
                  rows={3}
                  value={gradeFeedback}
                  onChange={(e) => setGradeFeedback(e.target.value)}
                  placeholder="Provide clear, constructive feedback for the learner..."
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
              Request Resubmission
            </SecondaryButton>
            <PrimaryButton
              type="button"
              disabled={savingSubGrade}
              onClick={() => submitAssignmentGrade("graded")}
              className="gap-1.5"
            >
              <Save className="h-4 w-4" />
              {savingSubGrade ? "Saving..." : "Approve & Grade"}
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
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-[#14265B] dark:text-slate-100">
              Grade Quiz Attempt
            </DialogTitle>
            <DialogDescription>
              {gradingAttempt
                ? `${gradingAttempt.learnerName} · ${gradingAttempt.quizTitle} (${gradingAttempt.cohortName})`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {gradingAttempt && (
            <div className="space-y-4">
              {gradingAttempt.shortAnswerQuestions.length > 0 && (
                <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#14265B] dark:text-slate-200">
                    Short-Answer Responses
                  </p>
                  {gradingAttempt.shortAnswerQuestions.map((sq, idx) => {
                    const ans = gradingAttempt.answers[sq.id];
                    return (
                      <div
                        key={sq.id || idx}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Q{idx + 1}: {sq.prompt}
                          </p>
                          <span className="text-[11px] text-slate-500 shrink-0">
                            {sq.marks} pts
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                          {typeof ans === "string" && ans.trim()
                            ? ans
                            : "No answer submitted."}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="hub-quiz-score"
                  label={`Total Score (0 - ${gradingAttempt.maxScore})`}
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
                          Result Preview:{" "}
                        </span>
                        <span
                          className={cn(
                            "font-semibold",
                            willPass
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-red-600 dark:text-red-400"
                          )}
                        >
                          {pct}% ({willPass ? "Pass" : "Fail"} · requires{" "}
                          {gradingAttempt.passingScore}%)
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>

              <FormField id="hub-quiz-feedback" label="Feedback for Learner">
                <Textarea
                  id="hub-quiz-feedback"
                  rows={3}
                  value={attemptFeedback}
                  onChange={(e) => setAttemptFeedback(e.target.value)}
                  placeholder="Optional feedback on quiz performance..."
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
              {savingAttemptGrade ? "Saving..." : "Save Quiz Grade"}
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
              Are you sure you want to permanently delete &ldquo;{deleteQuizTarget?.title ?? ""}&rdquo; and all learner attempts?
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
              Are you sure you want to permanently delete &ldquo;{deleteAssignmentTarget?.title ?? ""}&rdquo; and all learner submissions?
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
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
