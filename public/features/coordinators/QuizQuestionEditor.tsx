"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  QUESTION_TYPE_LABELS,
  changeQuestionType,
  type QuizQuestionDraft,
  type QuizQuestionType,
} from "@/features/coordinators/quiz-questions";

/** Keeps the text as typed, so a comma or space at the end is not removed while typing. */
function AcceptedAnswersInput({
  answers,
  onChange,
  placeholder,
}: {
  answers: string[];
  onChange: (answers: string[]) => void;
  placeholder: string;
}) {
  const [text, setText] = React.useState(answers.join(", "));
  return (
    <Input
      value={text}
      aria-label="Accepted answers"
      onChange={(e) => {
        setText(e.target.value);
        onChange(
          e.target.value
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        );
      }}
      placeholder={placeholder}
      className="h-8 text-xs bg-white dark:bg-slate-900"
    />
  );
}

export function QuizQuestionEditor({
  question: q,
  label,
  onChange,
  actions,
}: {
  question: QuizQuestionDraft;
  label: string;
  onChange: (question: QuizQuestionDraft) => void;
  actions?: React.ReactNode;
}) {
  const update = (patch: Partial<QuizQuestionDraft>) => onChange({ ...q, ...patch });
  return (
    <div
      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Badge className="bg-[#14265B] text-white">
            {label}
          </Badge>
          <Select
            value={q.type}
            onValueChange={(v) =>
              onChange(changeQuestionType(q, v as QuizQuestionType))
            }
          >
            <SelectTrigger className="h-8 w-44 text-xs bg-white dark:bg-slate-900">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(
                Object.keys(QUESTION_TYPE_LABELS) as QuizQuestionType[]
              ).map((tKey) => (
                <SelectItem key={tKey} value={tKey}>
                  {QUESTION_TYPE_LABELS[tKey]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={q.difficulty}
            onValueChange={(v) =>
              update({
                difficulty: v as "easy" | "medium" | "hard",
              })
            }
          >
            <SelectTrigger className="h-8 w-28 text-xs bg-white dark:bg-slate-900">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="easy">Easy</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="hard">Hard</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-slate-500">Marks:</span>
            <Input
              type="number"
              step="0.5"
              min={0.5}
              max={100}
              value={q.marks}
              onChange={(e) =>
                update({
                  marks: Number(e.target.value) || 1,
                })
              }
              className="h-8 w-16 text-xs bg-white dark:bg-slate-900"
            />
          </div>
        </div>

        {actions && <div className="flex items-center gap-1">{actions}</div>}
      </div>

      <Textarea
        rows={2}
        value={q.prompt}
        onChange={(e) =>
          update({ prompt: e.target.value })
        }
        placeholder="Enter your question prompt..."
        className="bg-white dark:bg-slate-900 text-xs"
      />

      {/* Type-specific Answer Config */}
      {(q.type === "multiple_choice" || q.type === "true_false") && (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Select the single correct answer:
          </p>
          {q.options.map((opt, oIdx) => (
            <div key={oIdx} className="flex items-center gap-2">
              <input
                type="radio"
                name={`correct-${q.id}`}
                checked={q.correctIndex === oIdx}
                onChange={() =>
                  update({ correctIndex: oIdx })
                }
                className="h-4 w-4 accent-[#EF863E]"
              />
              <Input
                value={opt}
                disabled={q.type === "true_false"}
                onChange={(e) => {
                  const nextOpts = [...q.options];
                  nextOpts[oIdx] = e.target.value;
                  update({ options: nextOpts });
                }}
                placeholder={`Option ${oIdx + 1}`}
                className="h-8 text-xs bg-white dark:bg-slate-900"
              />
            </div>
          ))}
        </div>
      )}

      {q.type === "multi_select" && (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Check all correct answers:
          </p>
          {q.options.map((opt, oIdx) => {
            const checked = q.correctIndices.includes(oIdx);
            return (
              <div key={oIdx} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? [...q.correctIndices, oIdx]
                      : q.correctIndices.filter((i) => i !== oIdx);
                    update({ correctIndices: next });
                  }}
                  className="h-4 w-4 accent-[#EF863E]"
                />
                <Input
                  value={opt}
                  onChange={(e) => {
                    const nextOpts = [...q.options];
                    nextOpts[oIdx] = e.target.value;
                    update({ options: nextOpts });
                  }}
                  placeholder={`Option ${oIdx + 1}`}
                  className="h-8 text-xs bg-white dark:bg-slate-900"
                />
              </div>
            );
          })}
        </div>
      )}

      {(q.type === "fill_blank" || q.type === "short_answer") && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            {q.type === "fill_blank"
              ? "Accepted Answers (comma-separated, case-insensitive auto-graded):"
              : "Accepted Keywords (optional — leave empty for manual grading):"}
          </p>
          <AcceptedAnswersInput
            key={q.id}
            answers={q.acceptedAnswers}
            onChange={(acceptedAnswers) => update({ acceptedAnswers })}
            placeholder={
              q.type === "fill_blank"
                ? "e.g. HTML, HyperText Markup Language"
                : "Leave blank to grade manually in Results tab"
            }
          />
        </div>
      )}

      {q.type === "matching" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Matching Pairs (Left Term → Right Match):
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                update({
                  matchingPairs: [
                    ...q.matchingPairs,
                    { left: "", right: "" },
                  ],
                })
              }
              className="h-7 text-[11px]"
            >
              + Pair
            </Button>
          </div>
          {q.matchingPairs.map((pair, pIdx) => (
            <div key={pIdx} className="grid grid-cols-2 gap-2">
              <Input
                value={pair.left}
                onChange={(e) => {
                  const next = [...q.matchingPairs];
                  next[pIdx] = { ...pair, left: e.target.value };
                  update({ matchingPairs: next });
                }}
                placeholder={`Term ${pIdx + 1}`}
                className="h-8 text-xs bg-white dark:bg-slate-900"
              />
              <Input
                value={pair.right}
                onChange={(e) => {
                  const next = [...q.matchingPairs];
                  next[pIdx] = { ...pair, right: e.target.value };
                  update({ matchingPairs: next });
                }}
                placeholder={`Matching answer ${pIdx + 1}`}
                className="h-8 text-xs bg-white dark:bg-slate-900"
              />
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <Input
          value={q.explanation}
          onChange={(e) =>
            update({ explanation: e.target.value })
          }
          placeholder="Note for the marking guide: why, or what a good answer says"
          className="h-8 text-xs bg-white dark:bg-slate-900"
        />
        <Input
          value={q.imageUrl}
          onChange={(e) =>
            update({ imageUrl: e.target.value })
          }
          placeholder="Question image URL (optional)"
          className="h-8 text-xs bg-white dark:bg-slate-900"
        />
      </div>
    </div>
  );
}
