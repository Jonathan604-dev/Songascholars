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

  const review: QuizReviewEntry[] = quiz.questions.map((q: StudentQuizQuestion) => {
    const qType = q.type ?? "multiple_choice";
    const rawAns = latest.answers?.[q.id] ?? null;
    const maxMarks = Number(q.marks ?? 1);
    let correct = false;

    if (qType === "multiple_choice" || qType === "true_false") {
      correct = typeof rawAns === "number" && rawAns === q.correctIndex;
    } else if (qType === "multi_select") {
      const expected = [...(q.correctIndices ?? [])].sort((a, b) => a - b);
      const selected = Array.isArray(rawAns)
        ? [...rawAns.map((n) => Number(n))].sort((a, b) => a - b)
        : [];
      correct =
        expected.length > 0 &&
        expected.length === selected.length &&
        expected.every((v, i) => v === selected[i]);
    } else if (qType === "fill_blank" || qType === "short_answer") {
      const accepted = (q.acceptedAnswers ?? []).map((a) => a.trim().toLowerCase());
      const text = typeof rawAns === "string" ? rawAns.trim().toLowerCase() : "";
      correct = accepted.length > 0 && text.length > 0 && accepted.includes(text);
    } else if (qType === "matching") {
      const pairs = q.matchingPairs ?? [];
      const submittedMap =
        rawAns && typeof rawAns === "object"
          ? (rawAns as Record<string, string>)
          : {};
      correct =
        pairs.length > 0 &&
        pairs.every(
          (p) =>
            (submittedMap[p.left] ?? "").trim().toLowerCase() ===
            p.right.trim().toLowerCase()
        );
    }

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
    score: latest.score,
    maxScore: latest.maxScore,
    percent,
    passed: latest.passed,
    gradingStatus: latest.gradingStatus ?? "auto_graded",
    feedback: latest.feedback ?? null,
    review,
  };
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

  React.useEffect(() => {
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quiz) return;
    setSubmitting(true);
    try {
      const res = await liveLearningApi.attemptQuiz(quiz.id, answers);
      const mappedReview: QuizReviewEntry[] = (res.review ?? []).map((r) => {
        const qMeta = quiz.questions.find((q) => q.id === r.questionId);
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

      setGradeResult({
        score: res.score,
        maxScore: res.maxScore,
        percent: res.percent,
        passed: res.passed,
        gradingStatus: res.gradingStatus ?? "auto_graded",
        review: mappedReview,
      });
      setMode("review");

      toast.success(
        res.gradingStatus === "pending_manual"
          ? `Quiz submitted! Auto-graded portion: ${res.score}/${res.maxScore}. Short answers pending instructor review.`
          : res.passed
          ? `Quiz passed! Score: ${res.score}/${res.maxScore} (${res.percent}%).`
          : `Quiz graded: ${res.score}/${res.maxScore} (${res.percent}%). Review your answers below.`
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

  const canRetake =
    quiz !== null &&
    (quiz.maxAttempts === undefined || quiz.attemptsCount < quiz.maxAttempts);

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
              ? `Passing score: ${quiz?.passingScore ?? 70}% · Submit to receive your automatic grade and answer review.`
              : `Automatic Grade & Answer Review · Passing score: ${quiz?.passingScore ?? 70}%`}
          </DialogDescription>
        </DialogHeader>

        {quiz && mode === "take" && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {quiz.questions.map((q, idx) => {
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
                {submitting ? "Grading..." : "Submit & See Grade"}
              </PrimaryButton>
            </DialogFooter>
          </form>
        )}

        {quiz && mode === "review" && gradeResult && (
          <div className="space-y-4">
            {/* Automatic Grade Summary Banner */}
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

                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-950 p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Correct Answer
                      </p>
                      <p className="mt-0.5 font-semibold text-emerald-800 dark:text-emerald-300">
                        {formatCorrectDisplay(entry)}
                      </p>
                    </div>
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
