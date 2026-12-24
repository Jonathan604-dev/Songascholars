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
import { Skeleton } from "@/components/ui/skeleton";
import { QuizAnswerField } from "@/features/student/QuizAnswerField";
import { enrollLabel, useCourseEnrollment } from "@/features/student/useCourseEnrollment";
import type {
  StudentQuizQuestion,
  StudentWorkspaceData,
} from "@/features/student/useStudentWorkspace";
import { guidanceApi, type GuidanceCourse, type MyGuidance } from "@/lib/api/guidance-api";
import { subscribeCacheInvalidation } from "@/lib/realtime/socket-client";
import { formatDate } from "@/lib/utils/formatters";

const LEVEL_LABEL = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };

interface SectionProps {
  data: StudentWorkspaceData | null;
  reload: (force?: boolean) => Promise<unknown>;
}

/** Both sections stay hidden if guidance is not set up: the pages work without it. */
function useMyGuidance() {
  const [guidance, setGuidance] = React.useState<MyGuidance | null>(null);
  const load = React.useCallback(
    () =>
      guidanceApi
        .getMine()
        .then(setGuidance)
        .catch(() => undefined),
    []
  );
  React.useEffect(() => {
    void load();
    return subscribeCacheInvalidation((event) => {
      if (event.entity === "learning" || event.entity === "opportunities") void load();
    });
  }, [load]);
  return { guidance, load };
}

function CourseAction({
  course,
  data,
  enrollingId,
  onStart,
  primary,
}: {
  course: GuidanceCourse;
  data: StudentWorkspaceData | null;
  enrollingId: string | null;
  onStart: ReturnType<typeof useCourseEnrollment>["startCourse"];
  primary: boolean;
}) {
  const Action = primary ? PrimaryButton : SecondaryButton;
  if (course.cohortId && course.state !== "not_started") {
    return (
      <Action size="sm" asChild>
        <Link href={`/applicant/my-courses/${course.cohortId}`}>
          {course.state === "completed" ? "Review" : "Continue"}
        </Link>
      </Action>
    );
  }
  const catalogCourse = data?.catalogCourses.find((c) => c.id === course.id);
  if (!course.open || !catalogCourse) {
    return <span className="text-xs text-[#64748B]">Enrolment closed</span>;
  }
  return (
    <Action
      type="button"
      size="sm"
      disabled={enrollingId !== null}
      loading={enrollingId === course.id}
      onClick={() => void onStart(catalogCourse)}
    >
      {enrollLabel(catalogCourse)}
    </Action>
  );
}

export function LearningPathsSection({ data, reload }: SectionProps) {
  const { guidance } = useMyGuidance();
  const enrolled = new Set((data?.enrolledCourses ?? []).map((c) => c.cohortId));
  const { startCourse, enrollingId, confirmationDialog } = useCourseEnrollment(enrolled, reload);
  if (!guidance || guidance.paths.length === 0) return null;

  return (
    <section className="space-y-4">
      <h2 className="font-serif text-xl font-bold text-[#14265B] dark:text-slate-100">
        Recommended paths
      </h2>
      {guidance.paths.map((path) => {
        const done = path.courses.filter((c) => c.state === "completed").length;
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
                  {path.programName}, {done} of {path.courses.length} courses completed
                </p>
              </div>
              <ol className="space-y-2">
                {path.courses.map((course, i) => {
                  const isNext = course.id === path.nextCourseId;
                  const Icon =
                    course.state === "completed"
                      ? CheckCircle2
                      : course.state === "in_progress"
                        ? PlayCircle
                        : Circle;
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
                          course.state === "completed"
                            ? "text-[#047857]"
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
                          {LEVEL_LABEL[course.level]}
                          {course.state === "completed"
                            ? ", completed"
                            : course.state === "in_progress"
                              ? `, ${course.progressPercent}% complete`
                              : isNext
                                ? ", take this one next"
                                : ""}
                        </p>
                      </div>
                      <CourseAction
                        course={course}
                        data={data}
                        enrollingId={enrollingId}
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
  const { guidance, load } = useMyGuidance();
  const [openTest, setOpenTest] = React.useState<{ programId: string; title: string } | null>(null);
  const [now] = React.useState(() => Date.now());
  const enrolled = new Set((data?.enrolledCourses ?? []).map((c) => c.cohortId));
  const { startCourse, enrollingId, confirmationDialog } = useCourseEnrollment(enrolled, reload);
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
                    {result ? `Your level: ${LEVEL_LABEL[result.level]}` : test.title}
                  </h2>
                  <p className="text-sm text-[#64748B]">
                    {result
                      ? `${test.programName}, ${result.percent}% on ${formatDate(result.takenAt)}.${
                          canTake ? "" : ` You can try again on ${formatDate(result.retakeAt)}.`
                        }`
                      : `Not sure where to begin in ${test.programName}? Answer ${test.questionCount} questions and we suggest courses for you.`}
                  </p>
                </div>
                {canTake &&
                  (result ? (
                    <SecondaryButton type="button" size="sm" onClick={() => setOpenTest(test)}>
                      Take it again
                    </SecondaryButton>
                  ) : (
                    <PrimaryButton type="button" size="sm" onClick={() => setOpenTest(test)}>
                      Take the test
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
                            <Badge variant="outline">{LEVEL_LABEL[course.level]}</Badge>
                          </p>
                          <p className="line-clamp-2 text-xs text-[#64748B]">{course.summary}</p>
                        </div>
                        <CourseAction
                          course={course}
                          data={data}
                          enrollingId={enrollingId}
                          onStart={startCourse}
                          primary={false}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-[#64748B]">
                    No open course to suggest right now. Please check again later.
                  </p>
                ))}
            </CardContent>
          </Card>
        );
      })}
      {confirmationDialog}
      <Dialog open={Boolean(openTest)} onOpenChange={(open) => !open && setOpenTest(null)}>
        <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{openTest?.title}</DialogTitle>
            <DialogDescription>
              Answer what you can and skip what you do not know. This test does not affect any grade.
            </DialogDescription>
          </DialogHeader>
          {openTest && (
            <TestForm
              programId={openTest.programId}
              onDone={async () => {
                setOpenTest(null);
                await load();
              }}
              onCancel={() => setOpenTest(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function TestForm({
  programId,
  onDone,
  onCancel,
}: {
  programId: string;
  onDone: () => Promise<void>;
  onCancel: () => void;
}) {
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

  if (error) {
    return (
      <p role="alert" className="py-6 text-center text-sm text-[#B91C1C]">
        {error}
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
      const res = await guidanceApi.submitTest(programId, answers);
      toast.success(`Your level is ${LEVEL_LABEL[res.level]}.`);
      await onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send your answers.");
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
        <SecondaryButton type="button" onClick={onCancel}>
          Cancel
        </SecondaryButton>
        <PrimaryButton
          type="submit"
          loading={sending}
          disabled={Object.keys(answers).length === 0}
        >
          See my level
        </PrimaryButton>
      </DialogFooter>
    </form>
  );
}
