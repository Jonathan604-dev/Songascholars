"use client";

import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  formatAnswer,
  markingRule,
  rightAnswer,
  type MarkedQuestion,
} from "@/features/assessment/marking";
import { cn } from "@/lib/utils/cn";
import { useLanguage } from "@/lib/i18n/useLanguage";

export type QuestionResult = "right" | "wrong" | "waiting" | "checked";

export interface QuizReviewEntry extends MarkedQuestion {
  questionId: string;
  prompt: string;
  selectedAnswer: unknown;
  result: QuestionResult;
  /** Null when only the total for all written answers is known. */
  marksAwarded: number | null;
  maxMarks: number;
  explanation?: string | null;
}

const LOOK: Record<
  QuestionResult,
  { label: string; icon: typeof Clock; box: string; badge: string; answer: string }
> = {
  right: {
    label: "Right",
    icon: CheckCircle2,
    box: "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20",
    badge:
      "border-emerald-300 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    answer: "text-emerald-700 dark:text-emerald-300",
  },
  wrong: {
    label: "Wrong",
    icon: XCircle,
    box: "border-red-200 bg-red-50/40 dark:border-red-900 dark:bg-red-950/20",
    badge: "border-red-300 bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
    answer: "text-red-700 dark:text-red-300",
  },
  waiting: {
    label: "Not checked yet",
    icon: Clock,
    box: "border-amber-200 bg-amber-50/40 dark:border-amber-900 dark:bg-amber-950/20",
    badge: "border-amber-300 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
    answer: "text-[#14265B] dark:text-slate-100",
  },
  checked: {
    label: "Checked by your teacher",
    icon: CheckCircle2,
    box: "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900",
    badge: "border-slate-300 bg-white text-[#14265B] dark:bg-slate-950 dark:text-slate-100",
    answer: "text-[#14265B] dark:text-slate-100",
  },
};

const headClass = "text-[10px] font-bold uppercase tracking-wider";

/** Every question with the marks the learner got and, when released, the marking guide. */
export function QuizReviewList({
  entries,
  showGuide,
}: {
  entries: QuizReviewEntry[];
  showGuide: boolean;
}) {
  const { t } = useLanguage();
  if (entries.length === 0) return null;
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-bold text-[#14265B] dark:text-slate-100">
        {showGuide ? t("Your marks and the marking guide") : t("Your marks")}
      </h3>
      <ol className="space-y-3">
        {entries.map((entry, i) => {
          const look = LOOK[entry.result];
          const Icon = look.icon;
          const right = rightAnswer(entry);
          return (
            <li
              key={entry.questionId || i}
              className={cn("space-y-2 rounded-xl border p-4 text-xs", look.box)}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 flex-1 basis-40 break-words text-sm font-semibold text-[#14265B] dark:text-slate-100">
                  {i + 1}. {entry.prompt}
                </p>
                <Badge variant="outline" className={cn("shrink-0 gap-1", look.badge)}>
                  <Icon className="h-3 w-3" />
                  {t(look.label)}
                  {entry.marksAwarded !== null && ` (${entry.marksAwarded}/${entry.maxMarks})`}
                </Badge>
              </div>

              <div className={cn("grid gap-2 pt-1", showGuide && right && "sm:grid-cols-2")}>
                <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-950">
                  <p className={cn(headClass, "text-slate-500 dark:text-slate-400")}>{t("Your answer")}</p>
                  <p className={cn("mt-0.5 whitespace-pre-line break-words font-medium", look.answer)}>
                    {formatAnswer(entry.type, entry.selectedAnswer, entry.options)}
                  </p>
                </div>
                {showGuide && right && (
                  <div className="rounded-lg border border-emerald-200 bg-white p-2.5 dark:border-emerald-800 dark:bg-slate-950">
                    <p className={cn(headClass, "text-emerald-700 dark:text-emerald-400")}>
                      {t("Right answer")}
                    </p>
                    <p className="mt-0.5 break-words font-semibold text-emerald-800 dark:text-emerald-300">
                      {right}
                    </p>
                  </div>
                )}
              </div>

              {showGuide && (
                <div className="space-y-1 text-slate-600 dark:text-slate-300">
                  <p>
                    <span className="font-semibold text-[#14265B] dark:text-slate-200">{t("Marks:")}{" "}</span>
                    {t(markingRule(entry, entry.maxMarks))}
                  </p>
                  {entry.explanation && (
                    <p className="whitespace-pre-line break-words">
                      <span className="font-semibold text-[#14265B] dark:text-slate-200">
                        {right ? t("Why: ") : t("What a good answer says: ")}
                      </span>
                      {entry.explanation}
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
