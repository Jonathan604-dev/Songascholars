"use client";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { StudentQuizQuestion } from "@/features/student/useStudentWorkspace";
import { cn } from "@/lib/utils/cn";
import { useLanguage } from "@/lib/i18n/useLanguage";

/** One question with the right input for its type. Used by quizzes and the starting test. */
export function QuizAnswerField({
  question: q,
  number,
  answer,
  onChange,
}: {
  question: StudentQuizQuestion;
  number: number;
  answer: unknown;
  onChange: (answer: unknown) => void;
}) {
  const { t } = useLanguage();
  const qType = q.type ?? "multiple_choice";
  return (
    <div
      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 p-3 space-y-2.5 sm:p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
          {number}. {q.prompt}
        </p>
        <Badge variant="outline" className="shrink-0 text-[11px]">
          {q.marks ?? 1} {(q.marks ?? 1) === 1 ? t("mark") : t("marks")}
        </Badge>
      </div>

      {q.imageUrl && (
        <img
          src={q.imageUrl}
          alt={`Question ${number} visual`}
          className="max-h-56 w-full rounded-lg border border-slate-200 dark:border-slate-700 object-contain bg-white dark:bg-slate-950"
        />
      )}

      {(qType === "multiple_choice" || qType === "true_false") && (
        <div className="space-y-1.5">
          {q.options.map((opt, optIdx) => {
            const checked = answer === optIdx;
            return (
              <label
                key={optIdx}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 text-sm cursor-pointer transition-colors",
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
                    onChange(optIdx)
                  }
                />
                <span className="min-w-0 break-words">{opt}</span>
              </label>
            );
          })}
        </div>
      )}

      {qType === "multi_select" && (
        <div className="space-y-1.5">
          <p className="text-[11px] text-slate-500">
            {t("Choose all the right answers:")}
          </p>
          {q.options.map((opt, optIdx) => {
            const selectedArr = Array.isArray(answer)
              ? (answer as number[])
              : [];
            const checked = selectedArr.includes(optIdx);
            return (
              <label
                key={optIdx}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 text-sm cursor-pointer transition-colors",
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
                    onChange(next);
                  }}
                />
                <span className="min-w-0 break-words">{opt}</span>
              </label>
            );
          })}
        </div>
      )}

      {qType === "fill_blank" && (
        <Input
          value={typeof answer === "string" ? String(answer) : ""}
          onChange={(e) =>
            onChange(e.target.value)
          }
          placeholder={t("Write your answer...")}
          className="bg-white dark:bg-slate-950"
        />
      )}

      {qType === "short_answer" && (
        <Textarea
          rows={3}
          value={typeof answer === "string" ? String(answer) : ""}
          onChange={(e) =>
            onChange(e.target.value)
          }
          placeholder={t("Write your answer here...")}
          className="bg-white dark:bg-slate-950"
        />
      )}

      {qType === "matching" && (
        <div className="space-y-2">
          {(q.matchingLeft ?? []).map((leftLabel, pIdx) => {
            const currentMap =
              answer && typeof answer === "object"
                ? (answer as Record<string, string>)
                : {};
            return (
              <div
                key={pIdx}
                className="grid gap-2 sm:grid-cols-2 items-center"
              >
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {leftLabel}
                </span>
                <select
                  value={currentMap[leftLabel] ?? ""}
                  onChange={(e) =>
                    onChange({ ...currentMap, [leftLabel]: e.target.value })
                  }
                  className="h-11 w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                >
                  <option value="">{t("Choose...")}</option>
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
}
