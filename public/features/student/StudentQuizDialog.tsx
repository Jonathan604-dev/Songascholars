"use client";

import * as React from "react";
import {
  Award,
  ClipboardCheck,
  Clock,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { QuizReviewList, type QuizReviewEntry } from "@/features/assessment/QuizReviewList";
import { countLabel } from "@/features/student/learner-data";
import { QuizAnswerField } from "@/features/student/QuizAnswerField";
import { countUnanswered } from "@/features/student/quiz-status";
import { useDraft } from "@/features/student/useDraft";
import type {
  StudentQuizItem,
  StudentQuizQuestion,
} from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { cn } from "@/lib/utils/cn";
import { useLanguage } from "@/lib/i18n/useLanguage";

export interface QuizGradeResult {
  attemptId: string | null;
  resultsReleased: boolean;
  answersReleased: boolean;
  score: number;
  maxScore: number;
  percent: number;
  passed: boolean;
  gradingStatus: string;
  feedback?: string | null;
  review: QuizReviewEntry[];
}

interface StudentQuizDialogProps {
  quiz: StudentQuizItem | null;
  initialMode?: "take" | "review";
  onClose: () => void;
  onSubmitted: () => Promise<void>;
}

function buildReviewFromLatestAttempt(quiz: StudentQuizItem): QuizGradeResult | null {
  const latest = quiz.latestAttempt;
  if (!latest) return null;

  const resultsReleased = latest.resultsReleased !== false;
  const resultOf = new Map((latest.results ?? []).map((r) => [r.questionId, r]));
  const review = (resultsReleased ? quiz.questions : []).flatMap((q): QuizReviewEntry[] => {
    const result = resultOf.get(q.id);
    if (!result) return [];
    return [
      {
        ...q,
        ...result,
        type: q.type ?? "multiple_choice",
        options: q.options ?? [],
        selectedAnswer: latest.answers?.[q.id] ?? null,
      },
    ];
  });

  const percent =
    latest.percentage ??
    (latest.maxScore > 0 ? Math.round((latest.score / latest.maxScore) * 100) : 0);

  return {
    attemptId: latest.id,
    resultsReleased,
    answersReleased: Boolean(latest.answersReleased),
    score: latest.score,
    maxScore: latest.maxScore,
    percent,
    passed: latest.passed,
    gradingStatus: latest.gradingStatus ?? "auto_graded",
    feedback: latest.feedback ?? null,
    review,
  };
}

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  return `${minutes}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

/** Each quiz gets its own window state, so nothing from the quiz before is shown. */
export function StudentQuizDialog(props: StudentQuizDialogProps) {
  return <QuizDialog key={`${props.quiz?.id ?? ""}:${props.initialMode ?? "take"}`} {...props} />;
}

function QuizDialog({
  quiz,
  initialMode = "take",
  onClose,
  onSubmitted,
}: StudentQuizDialogProps) {
  const { t } = useLanguage();
  const draft = useDraft<Record<string, unknown>>(`quiz:${quiz?.id ?? ""}`);
  const opensReview = initialMode === "review" && Boolean(quiz?.latestAttempt);
  const [mode, setMode] = React.useState<"take" | "review">(opensReview ? "review" : "take");
  const [answers, setAnswers] = React.useState<Record<string, unknown>>(
    () => (quiz && draft.read()) || {}
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [gradeResult, setGradeResult] = React.useState<QuizGradeResult | null>(() =>
    quiz && opensReview ? buildReviewFromLatestAttempt(quiz) : null
  );

  // Questions of timed quizzes arrive only once the learner starts the clock.
  const [started, setStarted] = React.useState<{
    questions: StudentQuizQuestion[];
    endsAt: number | null;
  } | null>(null);
  const [starting, setStarting] = React.useState(false);
  const [secondsLeft, setSecondsLeft] = React.useState<number | null>(null);
  const [attemptsAtOpen] = React.useState(quiz?.attemptsCount ?? 0);
  const [submittedHere, setSubmittedHere] = React.useState(0);
  // Set when the learner sends with empty answers, to ask once if they are sure.
  const [askAboutEmpty, setAskAboutEmpty] = React.useState(false);

  const needsStart = Boolean(quiz?.timeLimitMinutes) && !started;
  const questions = started?.questions ?? quiz?.questions ?? [];

  const handleStart = async () => {
    if (!quiz) return;
    setStarting(true);
    try {
      const res = await liveLearningApi.startQuiz(quiz.id);
      if (!quiz.inProgress) {
        draft.write(null);
        setAnswers({});
      }
      setSecondsLeft(res.secondsRemaining);
      setStarted({
        questions: res.questions,
        endsAt:
          res.secondsRemaining === null
            ? null
            : Date.now() + res.secondsRemaining * 1000,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Could not start the quiz."));
      await onSubmitted();
    } finally {
      setStarting(false);
    }
  };

  const submitAnswers = async () => {
    if (!quiz || submitting) return;
    setSubmitting(true);
    try {
      const res = await liveLearningApi.attemptQuiz(quiz.id, answers);
      const resultsReleased = res.resultsReleased !== false;
      draft.write(null);
      setAskAboutEmpty(false);
      setStarted(null);
      setSecondsLeft(null);
      setSubmittedHere((n) => n + 1);
      setGradeResult({
        attemptId: res.attemptId,
        resultsReleased,
        answersReleased: Boolean(res.answersReleased),
        score: res.score,
        maxScore: res.maxScore,
        percent: res.percent,
        passed: res.passed,
        gradingStatus: res.gradingStatus ?? "auto_graded",
        review: res.review,
      });
      setMode("review");

      toast.success(
        !resultsReleased
          ? t("Your answers were sent. You will see your result later.")
          : res.gradingStatus === "pending_manual"
          ? t("Your answers were sent. Your teacher will check the written answers.")
          : res.passed
          ? t("You passed. Score: {0}/{1}.", res.score, res.maxScore)
          : t("Your score is {0}/{1}.", res.score, res.maxScore)
      );
      await onSubmitted();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("Could not send your answers.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const unanswered = countUnanswered(questions, answers);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (unanswered > 0 && !askAboutEmpty) setAskAboutEmpty(true);
    else void submitAnswers();
  };

  // Tick the countdown and submit whatever is filled in when it reaches zero.
  const submitRef = React.useRef(submitAnswers);
  React.useEffect(() => {
    submitRef.current = submitAnswers;
  });
  const endsAt = started?.endsAt ?? null;
  React.useEffect(() => {
    if (endsAt === null) return;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) {
        clearInterval(timer);
        void submitRef.current();
      }
    }, 500);
    return () => clearInterval(timer);
  }, [endsAt]);

  // The newest data wins, so marks a teacher gives show up while this window is open.
  const shown =
    quiz && gradeResult?.attemptId && quiz.latestAttempt?.id === gradeResult.attemptId
      ? buildReviewFromLatestAttempt(quiz)
      : gradeResult;

  const canRetake =
    quiz !== null &&
    (quiz.availability ?? "open") === "open" &&
    (quiz.maxAttempts === undefined ||
      Math.max(quiz.attemptsCount, attemptsAtOpen + submittedHere) < quiz.maxAttempts);

  return (
    <Dialog
      open={Boolean(quiz)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-2xl max-h-[88dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#14265B] dark:text-slate-100">
            <ClipboardCheck className="h-5 w-5 text-[#EF863E]" />
            <span>{quiz?.title}</span>
          </DialogTitle>
          <DialogDescription>
            {mode === "take"
              ? t("You need {0}% to pass", quiz?.passingScore ?? 70)
              : t("Your result · You need {0}% to pass", quiz?.passingScore ?? 70)}
          </DialogDescription>
        </DialogHeader>

        {quiz && mode === "take" && needsStart && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-[#14265B] dark:border-amber-800 dark:bg-amber-950/30 dark:text-slate-100">
              <Clock className="h-5 w-5 shrink-0 text-amber-600" />
              <p>
                {quiz.inProgress
                  ? t("You already started this quiz and the clock is still running.")
                  : t("You have {0} for {1}. The clock keeps running if you close this window. Starting uses one try.", countLabel(quiz.timeLimitMinutes ?? 0, "minute"), countLabel(quiz.questionCount, "question"))}
              </p>
            </div>
            <DialogFooter>
              <SecondaryButton type="button" onClick={onClose}>
                {t("Cancel")}
              </SecondaryButton>
              <PrimaryButton
                type="button"
                disabled={starting}
                onClick={() => void handleStart()}
              >
                {starting ? t("Starting...") : quiz.inProgress ? t("Go on") : t("Start now")}
              </PrimaryButton>
            </DialogFooter>
          </div>
        )}

        {quiz && mode === "take" && !needsStart && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {secondsLeft !== null && (
              <div
                role="timer"
                className={cn(
                  "sticky top-0 z-10 flex items-center justify-center gap-2 rounded-lg border bg-white py-2 text-sm font-bold dark:bg-slate-950",
                  secondsLeft <= 60
                    ? "border-red-300 text-red-700 dark:text-red-300"
                    : "border-slate-200 text-[#14265B] dark:border-slate-700 dark:text-slate-100"
                )}
              >
                <Clock className="h-4 w-4" />
                <span>{t("Time left:")}{" "}{formatClock(secondsLeft)}</span>
              </div>
            )}
            {questions.map((q, idx) => (
              <QuizAnswerField
                key={q.id}
                question={q}
                number={idx + 1}
                answer={answers[q.id]}
                onChange={(answer) => {
                  const next = { ...answers, [q.id]: answer };
                  setAnswers(next);
                  draft.write(next);
                  setAskAboutEmpty(false);
                }}
              />
            ))}

            {askAboutEmpty && (
              <p
                role="alert"
                className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-[#14265B] dark:border-amber-800 dark:bg-amber-950/30 dark:text-slate-100"
              >
                {t("You did not answer")}{" "}{t(countLabel(unanswered, "question"))}{t(". You can go back and answer, or send it like this.")}
              </p>
            )}
            <DialogFooter>
              <SecondaryButton type="button" onClick={onClose}>
                {t("Finish later")}
              </SecondaryButton>
              <PrimaryButton type="submit" loading={submitting}>
                {askAboutEmpty ? t("Send anyway") : t("Send my answers")}
              </PrimaryButton>
            </DialogFooter>
          </form>
        )}

        {quiz && mode === "review" && shown && (
          <div className="space-y-4">
            {!shown.resultsReleased && (
              <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-[#14265B] dark:border-amber-800 dark:bg-amber-950/30 dark:text-slate-100">
                <Clock className="h-5 w-5 shrink-0 text-amber-600" />
                <p>
                  {t("Your answers were sent. You will see your result when the quiz closes or when you have no tries left.")}
                </p>
              </div>
            )}
            {/* Automatic Grade Summary Banner */}
            {shown.resultsReleased && (
            <div
              className={cn(
                "rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4",
                shown.gradingStatus === "pending_manual"
                  ? "border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30"
                  : shown.passed
                  ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30"
                  : "border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/30"
              )}
            >
              <div className="flex items-center gap-3">
                {shown.gradingStatus === "pending_manual" ? (
                  <Clock className="h-8 w-8 text-amber-600 shrink-0" />
                ) : shown.passed ? (
                  <Award className="h-8 w-8 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="h-8 w-8 text-red-600 shrink-0" />
                )}
                <div>
                  <p className="text-base font-bold text-[#14265B] dark:text-slate-100">
                    {shown.gradingStatus === "pending_manual"
                      ? t("Sent. Your teacher will check the written answers")
                      : shown.passed
                      ? t("Well done! You passed")
                      : t("Not passed yet. Look at your answers")}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {shown.gradingStatus === "pending_manual" ? t("Score so far") : t("Score")}: <strong>{shown.score} / {shown.maxScore}</strong> ({shown.percent}{t("%) · You need")}{" "}{quiz.passingScore}%
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span
                  className={cn(
                    "inline-flex items-center rounded-full px-3 py-1 text-sm font-bold",
                    shown.passed
                      ? "bg-emerald-600 text-white"
                      : shown.gradingStatus === "pending_manual"
                      ? "bg-amber-600 text-white"
                      : "bg-red-600 text-white"
                  )}
                >
                  {shown.percent}%
                </span>
              </div>
            </div>
            )}

            {shown.feedback && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/30 p-3 text-xs text-blue-900 dark:text-blue-200">
                <span className="font-semibold">{t("Teacher:")}{" "}</span>
                {shown.feedback}
              </div>
            )}

            <QuizReviewList entries={shown.review} showGuide={shown.answersReleased} />

            <DialogFooter className="flex flex-wrap gap-2">
              {canRetake && (
                <SecondaryButton
                  type="button"
                  onClick={() => {
                    setAnswers({});
                    setGradeResult(null);
                    setMode("take");
                  }}
                  className="gap-1.5"
                >
                  <RotateCcw className="h-4 w-4" />
                  {t("Try again")}
                </SecondaryButton>
              )}
              <PrimaryButton type="button" onClick={onClose}>
                {t("Done")}
              </PrimaryButton>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
