"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Compass, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
import { QuizReviewList } from "@/features/assessment/QuizReviewList";
import { currentApplication, joinBlock } from "@/features/student/course-application";
import { nextInPath } from "@/features/student/course-steps";
import { countLabel, isCourseFinished } from "@/features/student/learner-data";
import { courseButtonLabel, courseHref } from "@/features/student/MyCourseCard";
import { QuizAnswerField } from "@/features/student/QuizAnswerField";
import { useCourseEnrollment } from "@/features/student/useCourseEnrollment";
import type {
  StudentQuizQuestion,
  StudentWorkspaceData,
} from "@/features/student/useStudentWorkspace";
import {
  guidanceApi,
  type GuidanceCourse,
  type MyGuidance,
  type PlacementOutcome,
} from "@/lib/api/guidance-api";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { subscribeCacheInvalidation } from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import { runSoon } from "@/lib/utils/run-soon";
import { useLanguage } from "@/lib/i18n/useLanguage";

const LEVEL_LABEL = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };

interface SectionProps {
  data: StudentWorkspaceData;
  reload: (force?: boolean) => Promise<unknown>;
}

/** Both sections stay hidden if guidance is not set up: the pages work without it. */
function useMyGuidance() {
  const userId = getActiveDemoUser(useDemoStore())?.id;
  const [guidance, setGuidance] = React.useState<MyGuidance | null>(null);
  const [failed, setFailed] = React.useState(false);
  const load = React.useCallback(
    async (fresh = false) => {
      if (fresh) await invalidateEntityCache("learning");
      try {
        setGuidance(await guidanceApi.getMine(userId));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    },
    [userId]
  );
  React.useEffect(() => {
    const cancelFirst = runSoon(() => void load());
    const stop = subscribeCacheInvalidation((event) => {
      if (event.entity === "learning" || event.entity === "opportunities") void load(true);
    });
    return () => {
      cancelFirst();
      stop();
    };
  }, [load]);
  return { guidance, failed, load };
}

function CourseAction({
  course,
  data,
  enrollingId,
  onStart,
  label,
  primary,
}: {
  course: GuidanceCourse;
  data: StudentWorkspaceData;
  enrollingId: string | null;
  onStart: ReturnType<typeof useCourseEnrollment>["startCourse"];
  label: ReturnType<typeof useCourseEnrollment>["actionLabel"];
  primary: boolean;
}) {
  const { t } = useLanguage();
  const Action = primary ? PrimaryButton : SecondaryButton;
  const joined = data.enrolledCourses.find((c) => c.courseId === course.id);
  if (joined) {
    return joined.accessExpired && isCourseFinished(joined) ? null : (
      <Action size="sm" asChild>
        <Link href={courseHref(joined)}>{t(courseButtonLabel(joined))}</Link>
      </Action>
    );
  }
  const catalogCourse = data.catalogCourses.find((c) => c.id === course.id);
  if (!catalogCourse) return null;
  const block = currentApplication(data.applications, course.id) ? null : joinBlock(catalogCourse);
  if (block) {
    return (
      <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">{t(block.reason)}</span>
    );
  }
  return (
    <Action
      type="button"
      size="sm"
      disabled={enrollingId !== null}
      loading={enrollingId === course.id}
      onClick={() => void onStart(catalogCourse)}
    >
      {label(catalogCourse)}
    </Action>
  );
}

export function LearningPathsSection({ data, reload }: SectionProps) {
  const { t } = useLanguage();
  const { guidance, failed, load } = useMyGuidance();
  const { startCourse, actionLabel, enrollingId, confirmationDialog } = useCourseEnrollment(
    data,
    reload
  );
  if (!guidance) {
    return failed ? (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm text-[#64748B] dark:text-slate-400">
            {t("Could not load the paths we suggest.")}
          </p>
          <SecondaryButton type="button" size="sm" onClick={() => void load(true)}>
            {t("Try again")}
          </SecondaryButton>
        </CardContent>
      </Card>
    ) : (
      <Skeleton className="h-40 w-full rounded-xl" />
    );
  }
  if (guidance.paths.length === 0) return null;

  return (
    <section className="space-y-4">
      <h2 className="font-serif text-xl font-bold text-[#14265B] dark:text-slate-100">
        {t("Paths we suggest")}
      </h2>
      {guidance.paths.map((path) => {
        const joinedOf = (id: string) => data.enrolledCourses.find((c) => c.courseId === id);
        const isDone = (id: string) => {
          const joined = joinedOf(id);
          return Boolean(joined && isCourseFinished(joined));
        };
        const done = path.courses.filter((c) => isDone(c.id)).length;
        const nextId = nextInPath(path.courses.map((c) => c.id), data);
        return (
          <Card key={path.id}>
            <CardContent className="space-y-4 p-5">
              <div className="space-y-1">
                <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                  {path.title}
                </h3>
                {path.description && (
                  <p className="text-sm text-[#475569] dark:text-slate-300">{path.description}</p>
                )}
                <p className="text-xs text-[#64748B]">
                  {path.programName} · {done}{" "}{t("of")}{" "}{t(countLabel(path.courses.length, "course"))}{" "}{t("finished")}
                </p>
                <Progress
                  value={Math.round((done / path.courses.length) * 100)}
                  aria-label={t("Courses finished in {0}", path.title)}
                />
              </div>
              <ol className="space-y-2">
                {path.courses.map((course, i) => {
                  const isNext = course.id === nextId;
                  const joined = joinedOf(course.id);
                  const finished = isDone(course.id);
                  const Icon = finished ? CheckCircle2 : joined ? PlayCircle : Circle;
                  return (
                    <li
                      key={course.id}
                      aria-current={isNext ? "step" : undefined}
                      className={`flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 ${
                        isNext
                          ? "border-[#EF863E]"
                          : "border-[#E5E7EB] dark:border-slate-700"
                      }`}
                    >
                      <Icon
                        className={`h-5 w-5 shrink-0 ${
                          finished
                            ? "text-emerald-700 dark:text-emerald-400"
                            : isNext
                              ? "text-[#EF863E]"
                              : "text-[#94A3B8]"
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[#14265B] dark:text-slate-100">
                          {i + 1}. {course.title}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {t(LEVEL_LABEL[course.level])}
                          {joined && !finished && t(" · {0}% of lessons done", joined.progressPercent)}
                          {finished && t(" · Finished")}
                          {isNext && t(" · Take this one next")}
                        </p>
                      </div>
                      <CourseAction
                        course={course}
                        data={data}
                        enrollingId={enrollingId}
                        label={actionLabel}
                        onStart={startCourse}
                        primary={isNext}
                      />
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>
        );
      })}
      {confirmationDialog}
    </section>
  );
}

export function StartingTestCards({ data, reload }: SectionProps) {
  const { t } = useLanguage();
  const { guidance, load } = useMyGuidance();
  const [openTest, setOpenTest] = React.useState<{ programId: string; title: string } | null>(null);
  const [now] = React.useState(() => Date.now());
  const { startCourse, actionLabel, enrollingId, confirmationDialog } = useCourseEnrollment(
    data,
    reload
  );
  if (!guidance || guidance.tests.length === 0) return null;

  return (
    <>
      {guidance.tests.map((test) => {
        const { result } = test;
        const canTake = !result || new Date(result.retakeAt).getTime() <= now;
        return (
          <Card key={test.programId}>
            <CardContent className="space-y-4 p-5">
              <div className="flex flex-wrap items-center gap-4">
                <Compass className="h-8 w-8 shrink-0 text-[#EF863E]" />
                <div className="min-w-[200px] flex-1 space-y-1">
                  <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                    {result ? t("Your level: {0}", LEVEL_LABEL[result.level]) : test.title}
                  </h2>
                  <p className="text-sm text-[#64748B]">
                    {result
                      ? t("{0}, {1}% on {2}.{3}", test.programName, result.percent, formatDate(result.takenAt), canTake ? "" : ` You can try again on ${formatDate(result.retakeAt)}.`)
                      : t("Not sure where to begin in {0}? Answer {1} questions and we suggest courses for you.", test.programName, test.questionCount)}
                  </p>
                </div>
                {canTake &&
                  (result ? (
                    <SecondaryButton type="button" size="sm" onClick={() => setOpenTest(test)}>
                      {t("Take it again")}
                    </SecondaryButton>
                  ) : (
                    <PrimaryButton type="button" size="sm" onClick={() => setOpenTest(test)}>
                      {t("Take the test")}
                    </PrimaryButton>
                  ))}
              </div>
              {result &&
                (result.suggestions.length > 0 ? (
                  <ul className="space-y-2">
                    {result.suggestions.map((course) => (
                      <li
                        key={course.id}
                        className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-3 dark:border-slate-700"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-2 font-semibold text-[#14265B] dark:text-slate-100">
                            {course.title}
                            <Badge variant="outline">{t(LEVEL_LABEL[course.level])}</Badge>
                          </p>
                          <p className="line-clamp-2 text-xs text-[#64748B]">{course.summary}</p>
                        </div>
                        <CourseAction
                          course={course}
                          data={data}
                          enrollingId={enrollingId}
                        label={actionLabel}
                          onStart={startCourse}
                          primary={false}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-[#64748B]">
                    {t("No open course to suggest right now. Please check again later.")}
                  </p>
                ))}
            </CardContent>
          </Card>
        );
      })}
      {confirmationDialog}
      <Dialog open={Boolean(openTest)} onOpenChange={(open) => !open && setOpenTest(null)}>
        <DialogContent className="max-h-[88dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{openTest?.title}</DialogTitle>
            <DialogDescription>
              {t("Answer what you can and skip what you do not know. This test does not affect any grade.")}
            </DialogDescription>
          </DialogHeader>
          {openTest && (
            <TestForm
              programId={openTest.programId}
              onSent={() => load(true)}
              onClose={() => setOpenTest(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function TestForm({
  programId,
  onSent,
  onClose,
}: {
  programId: string;
  onSent: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const [outcome, setOutcome] = React.useState<PlacementOutcome | null>(null);
  const [questions, setQuestions] = React.useState<StudentQuizQuestion[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [answers, setAnswers] = React.useState<Record<string, unknown>>({});
  const [sending, setSending] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    guidanceApi
      .getTestQuestions(programId)
      .then((res) => {
        if (active) setQuestions(res.questions);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load the test.");
      });
    return () => {
      active = false;
    };
  }, [programId]);

  if (outcome) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 dark:border-slate-700 dark:bg-slate-900">
          <p className="font-bold text-[#14265B] dark:text-slate-100">
            {t("Your level is")}{" "}{t(LEVEL_LABEL[outcome.level])}
          </p>
          <p className="text-sm text-[#475569] dark:text-slate-300">
            {t("You got")}{" "}{outcome.score}{" "}{t("of")}{" "}{t(countLabel(outcome.maxScore, "mark"))} ({outcome.percent}%).
          </p>
        </div>
        <QuizReviewList entries={outcome.review} showGuide />
        <DialogFooter>
          <PrimaryButton type="button" onClick={onClose}>
            {t("Done")}
          </PrimaryButton>
        </DialogFooter>
      </div>
    );
  }
  if (error) {
    return (
      <p role="alert" className="py-6 text-center text-sm text-[#B91C1C]">
        {t(error)}
      </p>
    );
  }
  if (!questions) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      setOutcome(await guidanceApi.submitTest(programId, answers));
      await onSent();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Could not send your answers."));
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {questions.map((q, i) => (
        <QuizAnswerField
          key={q.id}
          question={q}
          number={i + 1}
          answer={answers[q.id]}
          onChange={(answer) => setAnswers((prev) => ({ ...prev, [q.id]: answer }))}
        />
      ))}
      <DialogFooter>
        <SecondaryButton type="button" onClick={onClose}>
          {t("Cancel")}
        </SecondaryButton>
        <PrimaryButton
          type="submit"
          loading={sending}
          disabled={Object.keys(answers).length === 0}
        >
          {t("See my level")}
        </PrimaryButton>
      </DialogFooter>
    </form>
  );
}
