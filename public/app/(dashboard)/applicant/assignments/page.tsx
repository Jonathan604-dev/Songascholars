"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  GraduationCap,
  HelpCircle,
  Send,
} from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ErrorState } from "@/components/shared/States";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { assignmentStage, isOverdue, submitLabel } from "@/features/student/assignment-status";
import {
  AssignmentHelp,
  marksLabel,
  SubmissionSummary,
  SubmitAssignmentDialog,
} from "@/features/student/AssignmentParts";
import { classroomHref, countLabel } from "@/features/student/learner-data";
import {
  quizActionLabel,
  quizStage,
  quizUnavailableLabel,
  type TaskStage,
} from "@/features/student/quiz-status";
import { StudentQuizDialog } from "@/features/student/StudentQuizDialog";
import {
  useStudentWorkspace,
  type StudentAssignmentItem,
  type StudentQuizItem,
} from "@/features/student/useStudentWorkspace";
import { cn } from "@/lib/utils/cn";
import { formatDateTime } from "@/lib/utils/formatters";
import { useLanguage } from "@/lib/i18n/useLanguage";

const STAGES: Record<TaskStage, { label: string; badge: BadgeProps["variant"] }> = {
  todo: { label: "To do", badge: "orange" },
  later: { label: "Opens later", badge: "neutral" },
  waiting: { label: "Waiting for a grade", badge: "info" },
  done: { label: "Done", badge: "success" },
  closed: { label: "Closed", badge: "neutral" },
};
const STAGE_ORDER = Object.keys(STAGES) as TaskStage[];

function stageOfAssignment(a: StudentAssignmentItem): TaskStage {
  const stage = assignmentStage(a);
  return stage === "graded" ? "done" : stage;
}

const mutedClass = "text-xs text-[#64748B] dark:text-slate-400";
const titleClass = "font-serif text-base font-bold text-[#14265B] dark:text-slate-100";
const rowClass =
  "space-y-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-4 dark:border-slate-700 dark:bg-slate-900";

function CourseLink({ cohortId, name }: { cohortId: string; name: string }) {
  return (
    <Link
      href={`${classroomHref({ cohortId, nextLessonId: null })}?tab=tasks`}
      className="inline-flex items-center text-xs font-semibold text-[#C26227] hover:underline pointer-coarse:min-h-8 dark:text-[#EF863E]"
    >
      {name}
    </Link>
  );
}

function TasksSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-52 w-full rounded-xl" />
    </div>
  );
}

export default function ApplicantAssignmentsPage() {
  const { t: tr } = useLanguage();
  const { data, loading, error, reload } = useStudentWorkspace();
  const [submitTarget, setSubmitTarget] = React.useState<StudentAssignmentItem | null>(null);
  const [activeQuiz, setActiveQuiz] = React.useState<StudentQuizItem | null>(null);
  const [quizDialogMode, setQuizDialogMode] = React.useState<"take" | "review">("take");
  const [tab, setTab] = React.useState<"all" | TaskStage>("all");
  const [courseFilter, setCourseFilter] = React.useState("all");

  const inCourse = (task: { cohortId: string }) =>
    courseFilter === "all" || task.cohortId === courseFilter;
  // Work to do first. The server already sorts assignments by their last day.
  const byStage = <T extends { stage: TaskStage }>(a: T, b: T) =>
    STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage);
  const assignments = (data?.assignments ?? [])
    .filter(inCourse)
    .map((item) => ({ item, stage: stageOfAssignment(item) }))
    .sort(byStage);
  const quizzes = (data?.quizzes ?? [])
    .filter(inCourse)
    .map((item) => ({ item, stage: quizStage(item) }))
    .sort(byStage);

  const all = [...assignments, ...quizzes];
  const countOf = (stage: TaskStage) => all.filter((t) => t.stage === stage).length;
  const shown = <T extends { stage: TaskStage }>(tasks: T[]) =>
    tasks.filter((t) => tab === "all" || t.stage === tab);
  const shownAssignments = shown(assignments);
  const shownQuizzes = shown(quizzes);

  const kpiCards = [
    { label: "All tasks", value: all.length, icon: ClipboardList },
    { label: "To do", value: countOf("todo"), icon: Clock },
    { label: "Waiting for a grade", value: countOf("waiting"), icon: Send },
    { label: "Done", value: countOf("done"), icon: CheckCircle2 },
  ];
  const tabs = [
    { id: "all" as const, label: "All", count: all.length },
    ...STAGE_ORDER.map((id) => ({ id, label: STAGES[id].label, count: countOf(id) }))
      // Keep the chosen tab when a live update empties it.
      .filter((t) => t.count > 0 || t.id === tab),
  ];
  const courses = data?.enrolledCourses ?? [];

  const openQuiz = (quiz: StudentQuizItem, mode: "take" | "review") => {
    setQuizDialogMode(mode);
    setActiveQuiz(quiz);
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={tr("Quizzes & Assignments")}>
        {loading && !data ? (
          <TasksSkeleton />
        ) : !data ? (
          <ErrorState
            title={tr("Could not load your quizzes and assignments")}
            message={tr(error) ?? tr("Check your internet and try again.")}
            onRetry={() => void reload(true)}
          />
        ) : data.assignments.length + data.quizzes.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center py-14 text-center">
              <GraduationCap className="mb-3 h-10 w-10 text-[#94A3B8]" />
              <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                {tr("No quizzes or assignments yet")}
              </h2>
              <p className="mb-4 mt-1 max-w-md text-sm text-[#64748B] dark:text-slate-400">
                {courses.length > 0
                  ? tr("When your teacher adds one, it will show here.")
                  : tr("Join a course first. Its quizzes and assignments will show here.")}
              </p>
              <PrimaryButton size="sm" asChild>
                <Link href={courses.length > 0 ? "/applicant/my-courses" : "/applicant/courses"}>
                  {courses.length > 0 ? tr("Go to My Courses") : tr("Browse Courses")}
                </Link>
              </PrimaryButton>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {kpiCards.map(({ label, value, icon: Icon }) => (
                <Card key={label}>
                  <CardContent className="space-y-1.5 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                        {tr(label)}
                      </span>
                      <Icon className="h-4 w-4 shrink-0 text-[#EF863E]" />
                    </div>
                    <p className="text-2xl font-bold text-[#14265B] dark:text-slate-100">{value}</p>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={tab === t.id}
                    onClick={() => setTab(t.id)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                      tab === t.id
                        ? "border-[#14265B] bg-[#14265B] text-white dark:border-[#EF863E]"
                        : "border-[#E5E7EB] bg-white text-[#14265B] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    )}
                  >
                    {tr(t.label)} ({t.count})
                  </button>
                ))}
              </div>
              {courses.length > 1 && (
                <Select value={courseFilter} onValueChange={setCourseFilter}>
                  <SelectTrigger className="w-full sm:w-[230px]" aria-label={tr("Course")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{tr("All my courses")}</SelectItem>
                    {courses.map((c) => (
                      <SelectItem key={c.cohortId} value={c.cohortId}>
                        {c.cohortName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {shownAssignments.length + shownQuizzes.length === 0 && (
              <Card>
                <CardContent className="py-10 text-center text-sm text-[#64748B] dark:text-slate-400">
                  {tr("Nothing here right now.")}
                </CardContent>
              </Card>
            )}

            {shownAssignments.length > 0 && (
              <Card>
                <CardContent className="space-y-3 p-5">
                  <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                    <ClipboardList className="h-5 w-5 text-[#EF863E]" />
                    {tr("Assignments (")}{shownAssignments.length})
                  </h2>
                  {shownAssignments.map(({ item, stage }) => (
                    <AssignmentRow
                      key={item.id}
                      assignment={item}
                      stage={stage}
                      onSend={() => setSubmitTarget(item)}
                    />
                  ))}
                </CardContent>
              </Card>
            )}

            {shownQuizzes.length > 0 && (
              <Card>
                <CardContent className="space-y-3 p-5">
                  <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                    <HelpCircle className="h-5 w-5 text-[#EF863E]" />
                    {tr("Quizzes (")}{shownQuizzes.length})
                  </h2>
                  {shownQuizzes.map(({ item, stage }) => (
                    <QuizRow key={item.id} quiz={item} stage={stage} onOpen={openQuiz} />
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        )}

        <SubmitAssignmentDialog
          assignment={submitTarget}
          onClose={() => setSubmitTarget(null)}
          onSubmitted={() => reload(true)}
        />
        <StudentQuizDialog
          quiz={activeQuiz && (data?.quizzes.find((q) => q.id === activeQuiz.id) ?? activeQuiz)}
          initialMode={quizDialogMode}
          onClose={() => setActiveQuiz(null)}
          onSubmitted={async () => {
            await reload(true);
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}

function AssignmentRow({
  assignment: a,
  stage,
  onSend,
}: {
  assignment: StudentAssignmentItem;
  stage: TaskStage;
  onSend: () => void;
}) {
  const { t } = useLanguage();
  const returned = a.submission?.status === "returned_for_revision";
  const label = submitLabel(a);
  return (
    <article className={rowClass}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={STAGES[stage].badge}>
              {returned && stage === "todo" ? t("Change and send again") : t(STAGES[stage].label)}
            </Badge>
            {stage === "todo" && isOverdue(a) && <Badge variant="danger">{t("Late")}</Badge>}
            <CourseLink cohortId={a.cohortId} name={a.cohortName} />
          </div>
          <h3 className={titleClass}>{a.title}</h3>
          <p className="line-clamp-3 whitespace-pre-line text-sm text-[#475569] dark:text-slate-300">
            {a.description}
          </p>
          <p className={mutedClass}>
            {stage === "todo" && isOverdue(a)
              ? t("The last day was {0}. You can still send it.", formatDateTime(a.dueDate))
              : t("Send by {0}", formatDateTime(a.dueDate))}{" "}
            · {t(marksLabel(a))}
          </p>
          {stage === "closed" && (
            <p className={mutedClass}>
              {a.tooLate ? t("The time to send it is over.") : t("Your time in this course is over.")}
            </p>
          )}
        </div>
        {label &&
          (stage === "todo" ? (
            <PrimaryButton size="sm" onClick={onSend}>
              <Send className="h-3.5 w-3.5" />
              <span>{t(label)}</span>
            </PrimaryButton>
          ) : (
            <SecondaryButton size="sm" onClick={onSend}>
              {t(label)}
            </SecondaryButton>
          ))}
      </div>
      <AssignmentHelp assignment={a} />
      <SubmissionSummary assignment={a} />
    </article>
  );
}

function QuizRow({
  quiz: q,
  stage,
  onOpen,
}: {
  quiz: StudentQuizItem;
  stage: TaskStage;
  onOpen: (quiz: StudentQuizItem, mode: "take" | "review") => void;
}) {
  const { t } = useLanguage();
  const last = q.latestAttempt;
  const label = quizActionLabel(q);
  const triesLeft = (q.maxAttempts ?? 0) - q.attemptsCount;
  const facts = [
    countLabel(q.questionCount, "question"),
    `${q.passingScore}% to pass`,
    q.timeLimitMinutes ? countLabel(q.timeLimitMinutes, "minute") : "",
    label && !q.passed && q.maxAttempts ? `${countLabel(triesLeft, "try", "tries")} left` : "",
    label && q.availableUntil ? `Closes ${formatDateTime(q.availableUntil)}` : "",
  ].filter(Boolean);
  const Action = stage === "todo" ? PrimaryButton : SecondaryButton;
  return (
    <article className={cn(rowClass, "sm:flex sm:items-center sm:justify-between sm:gap-4 sm:space-y-0")}>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={STAGES[stage].badge}>{t(STAGES[stage].label)}</Badge>
          <CourseLink cohortId={q.cohortId} name={q.cohortName} />
        </div>
        <h3 className={titleClass}>{q.title}</h3>
        {q.description && (
          <p className="text-sm text-[#475569] dark:text-slate-300">{q.description}</p>
        )}
        <p className={mutedClass}>{t(facts.join(" · "))}</p>
        {last && last.resultsReleased !== false && last.gradingStatus !== "pending_manual" && (
          <p className="text-xs font-semibold text-[#14265B] dark:text-slate-200">
            {t("Last score:")}{" "}{last.score}/{last.maxScore} ({last.passed ? t("passed") : t("not passed")})
          </p>
        )}
        {!label && !q.passed && <p className={mutedClass}>{t(quizUnavailableLabel(q))}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2 max-sm:*:flex-1">
        {last && (
          <SecondaryButton size="sm" onClick={() => onOpen(q, "review")}>
            {t("See result")}
          </SecondaryButton>
        )}
        {label && (
          <Action size="sm" onClick={() => onOpen(q, "take")}>
            {t(label)}
          </Action>
        )}
      </div>
    </article>
  );
}
