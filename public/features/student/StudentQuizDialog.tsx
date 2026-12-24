"use client";

import * as React from "react";
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
  StudentQuizItem,
  StudentQuizQuestion,
} from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { cn } from "@/lib/utils/cn";

export interface QuizReviewEntry {
  questionId: string;
  type: string;
  prompt: string;
  options: string[];
  selectedAnswer: unknown;
  correctIndex?: number | null;
  correctIndices?: number[] | null;
  acceptedAnswers?: string[] | null;
  matchingPairs?: Array<{ left: string; right: string }> | null;
  correct: boolean;
  marksAwarded: number;
  maxMarks: number;
  explanation?: string | null;
}

export interface QuizGradeResult {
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

function formatAnswerDisplay(
  type: string,
  val: unknown,
  options: string[]
): string {
  if (val === null || val === undefined || val === "") {
    return "No answer selected";
  }
  if (type === "multiple_choice" || type === "true_false") {
    const idx = Number(val);
    return Number.isFinite(idx) && options[idx] !== undefined
      ? options[idx]
      : String(val);
  }
  if (type === "multi_select") {
    const arr = Array.isArray(val) ? val : [];
    if (arr.length === 0) return "No options selected";
    return arr
      .map((v) => {
        const idx = Number(v);
        return options[idx] !== undefined ? options[idx] : String(v);
      })
      .join(", ");
  }
  if (type === "matching" && typeof val === "object") {
    const entries = Object.entries(val as Record<string, string>);
    if (entries.length === 0) return "No pairs matched";
    return entries.map(([l, r]) => `${l} -> ${r || "?"}`).join(" | ");
  }
  return String(val);
}

function formatCorrectDisplay(entry: QuizReviewEntry): string {
  const type = entry.type;
  if (type === "multiple_choice" || type === "true_false") {
    const idx = entry.correctIndex;
    if (typeof idx === "number" && entry.options[idx] !== undefined) {
      return entry.options[idx];
    }
    return "—";
  }
  if (type === "multi_select") {
    const idxs = entry.correctIndices ?? [];
    return idxs.map((i) => entry.options[i] ?? `#${i + 1}`).join(", ") || "—";
  }
  if (type === "fill_blank" || type === "short_answer") {
    const acc = entry.acceptedAnswers ?? [];
    return acc.length > 0 ? acc.join(" / ") : "Manually graded by instructor";
  }
  if (type === "matching") {
    const pairs = entry.matchingPairs ?? [];
    return pairs.map((p) => `${p.left} -> ${p.right}`).join(" | ") || "—";
  }
  return "—";
}

function buildReviewFromLatestAttempt(quiz: StudentQuizItem): QuizGradeResult | null {
  const latest = quiz.latestAttempt;
  if (!latest) return null;

  const resultsReleased = latest.resultsReleased !== false;
  const review: QuizReviewEntry[] = (resultsReleased ? quiz.questions : []).map((q: StudentQuizQuestion) => {
    const qType = q.type ?? "multiple_choice";
    const rawAns = latest.answers?.[q.id] ?? null;
    const maxMarks = Number(q.marks ?? 1);
    const correct = Boolean(latest.correctByQuestion?.[q.id]);

    return {
      questionId: q.id,
      type: qType,
      prompt: q.prompt,
      options: q.options ?? [],
      selectedAnswer: rawAns,
      correctIndex: q.correctIndex ?? null,
      correctIndices: q.correctIndices ?? null,
      acceptedAnswers: q.acceptedAnswers ?? null,
      matchingPairs: q.matchingPairs ?? null,
      correct,
      marksAwarded: correct ? maxMarks : 0,
      maxMarks,
      explanation: q.explanation ?? null,
    };
  });

  const percent =
    latest.percentage ??
    (latest.maxScore > 0 ? Math.round((latest.score / latest.maxScore) * 100) : 0);

  return {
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

/** Label for the button that opens a quiz, or null when it cannot be taken now. */
export function quizActionLabel(quiz: StudentQuizItem): string | null {
  if (quiz.inProgress) return "Resume Quiz";
  if (quiz.canStart === false) return null;
  return quiz.latestAttempt ? "Retake Quiz" : "Take Quiz";
}

export function quizUnavailableLabel(quiz: StudentQuizItem): string {
  if (quiz.availability === "not_open") {
    return quiz.availableFrom
      ? `Opens ${new Date(quiz.availableFrom).toLocaleString()}`
      : "Not open yet";
  }
  return quiz.availability === "closed" ? "Quiz closed" : "No attempts left";
}

export function StudentQuizDialog({
  quiz,
  initialMode = "take",
  onClose,
  onSubmitted,
}: StudentQuizDialogProps) {
  const [mode, setMode] = React.useState<"take" | "review">(initialMode);
  const [answers, setAnswers] = React.useState<Record<string, unknown>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [gradeResult, setGradeResult] = React.useState<QuizGradeResult | null>(null);

  // Questions of timed quizzes arrive only once the learner starts the clock.
  const [started, setStarted] = React.useState<{
    questions: StudentQuizQuestion[];
    endsAt: number | null;
  } | null>(null);
  const [starting, setStarting] = React.useState(false);
  const [secondsLeft, setSecondsLeft] = React.useState<number | null>(null);
  const [submittedHere, setSubmittedHere] = React.useState(0);

  const needsStart = Boolean(quiz?.timeLimitMinutes) && !started;
  const questions = started?.questions ?? quiz?.questions ?? [];

  React.useEffect(() => {
    setStarted(null);
    setSecondsLeft(null);
    setSubmittedHere(0);
    if (!quiz) return;
    setAnswers({});
    if (initialMode === "review" && quiz.latestAttempt) {
      setMode("review");
      setGradeResult(buildReviewFromLatestAttempt(quiz));
    } else {
      setMode("take");
      setGradeResult(null);
    }
  }, [quiz?.id, initialMode]);

  const handleStart = async () => {
    if (!quiz) return;
    setStarting(true);
    try {
      const res = await liveLearningApi.startQuiz(quiz.id);
      setSecondsLeft(res.secondsRemaining);
      setStarted({
        questions: res.questions,
        endsAt:
          res.secondsRemaining === null
            ? null
            : Date.now() + res.secondsRemaining * 1000,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start quiz.");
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
      const mappedReview: QuizReviewEntry[] = (res.review ?? []).map((r) => {
        const qMeta = questions.find((q) => q.id === r.questionId);
        return {
          questionId: r.questionId,
          type: r.type ?? qMeta?.type ?? "multiple_choice",
          prompt: r.prompt ?? qMeta?.prompt ?? "Question",
          options: r.options ?? qMeta?.options ?? [],
          selectedAnswer: r.selectedAnswer,
          correctIndex: r.correctIndex ?? null,
          correctIndices: r.correctIndices ?? null,
          acceptedAnswers: r.acceptedAnswers ?? null,
          matchingPairs: r.matchingPairs ?? null,
          correct: Boolean(r.correct),
          marksAwarded: Number(r.marksAwarded ?? (r.correct ? 1 : 0)),
          maxMarks: Number(r.maxMarks ?? qMeta?.marks ?? 1),
          explanation: r.explanation ?? null,
        };
      });

      const resultsReleased = res.resultsReleased !== false;
      setStarted(null);
      setSecondsLeft(null);
      setSubmittedHere((n) => n + 1);
      setGradeResult({
        resultsReleased,
        answersReleased: Boolean(res.answersReleased),
        score: res.score,
        maxScore: res.maxScore,
        percent: res.percent,
        passed: res.passed,
        gradingStatus: res.gradingStatus ?? "auto_graded",
        review: mappedReview,
      });
      setMode("review");

      toast.success(
        !resultsReleased
          ? "Quiz submitted. Your results will be released later."
          : res.gradingStatus === "pending_manual"
          ? `Quiz submitted! Auto-graded portion: ${res.score}/${res.maxScore}. Short answers pending instructor review.`
          : res.passed
          ? `Quiz passed! Score: ${res.score}/${res.maxScore} (${res.percent}%).`
          : `Quiz graded: ${res.score}/${res.maxScore} (${res.percent}%).`
      );
      await onSubmitted();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not submit quiz."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitAnswers();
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

  const canRetake =
    quiz !== null &&
    (quiz.availability ?? "open") === "open" &&
    (quiz.maxAttempts === undefined ||
      quiz.attemptsCount + submittedHere < quiz.maxAttempts);

  return (
    <Dialog
      open={Boolean(quiz)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#14265B] dark:text-slate-100">
            <ClipboardCheck className="h-5 w-5 text-[#EF863E]" />
            <span>{quiz?.title}</span>
          </DialogTitle>
          <DialogDescription>
            {mode === "take"
              ? `Passing score: ${quiz?.passingScore ?? 70}%`
              : `Quiz result · Passing score: ${quiz?.passingScore ?? 70}%`}
          </DialogDescription>
        </DialogHeader>

        {quiz && mode === "take" && needsStart && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-[#14265B] dark:border-amber-800 dark:bg-amber-950/30 dark:text-slate-100">
              <Clock className="h-5 w-5 shrink-0 text-amber-600" />
              <p>
                {quiz.inProgress
                  ? "This attempt has already started and the clock is still running."
                  : `You have ${quiz.timeLimitMinutes} minutes for ${quiz.questionCount} questions. The clock keeps running if you close this window, and starting uses one attempt.`}
              </p>
            </div>
            <DialogFooter>
              <SecondaryButton type="button" onClick={onClose}>
                Cancel
              </SecondaryButton>
              <PrimaryButton
                type="button"
                disabled={starting}
                onClick={() => void handleStart()}
              >
                {starting ? "Starting..." : quiz.inProgress ? "Resume Quiz" : "Start Quiz"}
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
                <span>Time left: {formatClock(secondsLeft)}</span>
              </div>
            )}
            {questions.map((q, idx) => {
              const qType = q.type ?? "multiple_choice";
              return (
                <div
                  key={q.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                      {idx + 1}. {q.prompt}
                    </p>
                    <Badge variant="outline" className="shrink-0 text-[11px]">
                      {q.marks ?? 1} {(q.marks ?? 1) === 1 ? "mark" : "marks"}
                    </Badge>
                  </div>

                  {q.imageUrl && (
                    <img
                      src={q.imageUrl}
                      alt={`Question ${idx + 1} visual`}
                      className="max-h-56 w-full rounded-lg border border-slate-200 dark:border-slate-700 object-contain bg-white dark:bg-slate-950"
                    />
                  )}

                  {(qType === "multiple_choice" || qType === "true_false") && (
                    <div className="space-y-1.5">
                      {q.options.map((opt, optIdx) => {
                        const checked = answers[q.id] === optIdx;
                        return (
                          <label
                            key={optIdx}
                            className={cn(
                              "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs cursor-pointer transition-colors",
                              checked
                                ? "border-[#EF863E] bg-orange-50/60 dark:bg-orange-950/30 font-semibold text-[#14265B] dark:text-slate-100"
                                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                            )}
                          >
                            <input
                              type="radio"
                              name={`quiz-q-${q.id}`}
                              checked={checked}
                              onChange={() =>
                                setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                              }
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {qType === "multi_select" && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-slate-500">
                        Select all correct answers:
                      </p>
                      {q.options.map((opt, optIdx) => {
                        const selectedArr = Array.isArray(answers[q.id])
                          ? (answers[q.id] as number[])
                          : [];
                        const checked = selectedArr.includes(optIdx);
                        return (
                          <label
                            key={optIdx}
                            className={cn(
                              "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs cursor-pointer transition-colors",
                              checked
                                ? "border-[#EF863E] bg-orange-50/60 dark:bg-orange-950/30 font-semibold text-[#14265B] dark:text-slate-100"
                                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const next = checked
                                  ? selectedArr.filter((i) => i !== optIdx)
                                  : [...selectedArr, optIdx];
                                setAnswers((prev) => ({ ...prev, [q.id]: next }));
                              }}
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {qType === "fill_blank" && (
                    <Input
                      value={typeof answers[q.id] === "string" ? String(answers[q.id]) : ""}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Type your exact answer..."
                      className="bg-white dark:bg-slate-950"
                    />
                  )}

                  {qType === "short_answer" && (
                    <Textarea
                      rows={3}
                      value={typeof answers[q.id] === "string" ? String(answers[q.id]) : ""}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Write your answer here..."
                      className="bg-white dark:bg-slate-950"
                    />
                  )}

                  {qType === "matching" && (
                    <div className="space-y-2">
                      {(q.matchingLeft ?? []).map((leftLabel, pIdx) => {
                        const currentMap =
                          answers[q.id] && typeof answers[q.id] === "object"
                            ? (answers[q.id] as Record<string, string>)
                            : {};
                        return (
                          <div
                            key={pIdx}
                            className="grid gap-2 sm:grid-cols-2 items-center"
                          >
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                              {leftLabel}
                            </span>
                            <select
                              value={currentMap[leftLabel] ?? ""}
                              onChange={(e) =>
                                setAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: {
                                    ...currentMap,
                                    [leftLabel]: e.target.value,
                                  },
                                }))
                              }
                              className="h-9 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                            >
                              <option value="">Select match...</option>
                              {(q.matchingRightOptions ?? []).map((rOpt, rIdx) => (
                                <option key={rIdx} value={rOpt}>
                                  {rOpt}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            <DialogFooter>
              <SecondaryButton type="button" onClick={onClose}>
                Cancel
              </SecondaryButton>
              <PrimaryButton type="submit" disabled={submitting}>
                {submitting ? "Submitting..." : "Submit Quiz"}
              </PrimaryButton>
            </DialogFooter>
          </form>
        )}

        {quiz && mode === "review" && gradeResult && (
          <div className="space-y-4">
            {!gradeResult.resultsReleased && (
              <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-[#14265B] dark:border-amber-800 dark:bg-amber-950/30 dark:text-slate-100">
                <Clock className="h-5 w-5 shrink-0 text-amber-600" />
                <p>
                  Your answers are submitted. Results are released when the quiz closes or
                  you have no attempts left.
                </p>
              </div>
            )}
            {gradeResult.resultsReleased &&
              !gradeResult.answersReleased &&
              quiz.allowAnswerReview !== false && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Correct answers appear when the quiz closes or you have no attempts left.
                </p>
              )}
            {/* Automatic Grade Summary Banner */}
            {gradeResult.resultsReleased && (
            <div
              className={cn(
                "rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4",
                gradeResult.gradingStatus === "pending_manual"
                  ? "border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30"
                  : gradeResult.passed
                  ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30"
                  : "border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/30"
              )}
            >
              <div className="flex items-center gap-3">
                {gradeResult.gradingStatus === "pending_manual" ? (
                  <Clock className="h-8 w-8 text-amber-600 shrink-0" />
                ) : gradeResult.passed ? (
                  <Award className="h-8 w-8 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="h-8 w-8 text-red-600 shrink-0" />
                )}
                <div>
                  <p className="text-base font-bold text-[#14265B] dark:text-slate-100">
                    {gradeResult.gradingStatus === "pending_manual"
                      ? "Submitted — Awaiting Short-Answer Review"
                      : gradeResult.passed
                      ? "Congratulations! You Passed"
                      : "Not Passed Yet — Review Your Answers"}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Score: <strong>{gradeResult.score} / {gradeResult.maxScore}</strong> ({gradeResult.percent}%) · Required: {quiz.passingScore}%
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span
                  className={cn(
                    "inline-flex items-center rounded-full px-3 py-1 text-sm font-bold",
                    gradeResult.passed
                      ? "bg-emerald-600 text-white"
                      : gradeResult.gradingStatus === "pending_manual"
                      ? "bg-amber-600 text-white"
                      : "bg-red-600 text-white"
                  )}
                >
                  {gradeResult.percent}%
                </span>
              </div>
            </div>
            )}

            {gradeResult.feedback && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/30 p-3 text-xs text-blue-900 dark:text-blue-200">
                <span className="font-semibold">Instructor Feedback: </span>
                {gradeResult.feedback}
              </div>
            )}

            {/* Question-by-Question Correct / Incorrect Breakdown */}
            <div className="space-y-3">
              {gradeResult.review.map((entry, idx) => (
                <div
                  key={entry.questionId || idx}
                  className={cn(
                    "rounded-xl border p-4 space-y-2 text-xs",
                    entry.correct
                      ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20"
                      : "border-red-200 bg-red-50/40 dark:border-red-900 dark:bg-red-950/20"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                      {idx + 1}. {entry.prompt}
                    </p>
                    <Badge
                      variant="outline"
                      className={cn(
                        "shrink-0 gap-1",
                        entry.correct
                          ? "border-emerald-300 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : "border-red-300 bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                      )}
                    >
                      {entry.correct ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <XCircle className="h-3 w-3" />
                      )}
                      {entry.correct ? "Correct" : "Incorrect"} ({entry.marksAwarded}/
                      {entry.maxMarks})
                    </Badge>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2 pt-1">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Your Answer
                      </p>
                      <p
                        className={cn(
                          "mt-0.5 font-medium",
                          entry.correct
                            ? "text-emerald-700 dark:text-emerald-300"
                            : "text-red-700 dark:text-red-300"
                        )}
                      >
                        {formatAnswerDisplay(
                          entry.type,
                          entry.selectedAnswer,
                          entry.options
                        )}
                      </p>
                    </div>

                    {gradeResult.answersReleased && (
                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-950 p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Correct Answer
                      </p>
                      <p className="mt-0.5 font-semibold text-emerald-800 dark:text-emerald-300">
                        {formatCorrectDisplay(entry)}
                      </p>
                    </div>
                    )}
                  </div>

                  {entry.explanation && (
                    <p className="text-slate-600 dark:text-slate-300 pt-1">
                      <span className="font-semibold text-[#14265B] dark:text-slate-200">
                        Explanation:{" "}
                      </span>
                      {entry.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>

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
                  Retake Quiz
                </SecondaryButton>
              )}
              <PrimaryButton type="button" onClick={onClose}>
                Done
              </PrimaryButton>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
