"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  markingRule,
  needsTeacher,
  rightAnswer,
  type MarkedQuestion,
} from "@/features/assessment/marking";
import { countLabel } from "@/features/student/learner-data";
import { cn } from "@/lib/utils/cn";

export interface GuideQuestion extends MarkedQuestion {
  id: string;
  prompt: string;
  marks: number;
  explanation: string;
}

const boxClass =
  "space-y-1.5 rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-950";
const mutedClass = "text-slate-600 dark:text-slate-300";
const strongClass = "font-semibold text-[#14265B] dark:text-slate-100";

/** The marking guide of a quiz. It follows the questions by itself; staff only add notes. */
export function QuizGuideEditor({
  questions,
  onNote,
}: {
  questions: GuideQuestion[];
  onNote: (questionId: string, note: string) => void;
}) {
  if (questions.length === 0) {
    return <p className={cn("text-xs", mutedClass)}>Add questions first. The guide is made from them.</p>;
  }
  const total = questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  return (
    <div className="space-y-2.5">
      <p className={cn("text-xs", mutedClass)}>
        This guide is made from your questions and always matches them. Total:{" "}
        {countLabel(total, "mark")}.
      </p>
      <ol className="space-y-2.5">
        {questions.map((q, i) => {
          const byTeacher = needsTeacher(q);
          const right = rightAnswer(q);
          const missing = byTeacher && !q.explanation.trim();
          return (
            <li key={q.id} className={boxClass}>
              <p className={cn("break-words", strongClass)}>
                {i + 1}. {q.prompt.trim() || "No question yet"}
              </p>
              {!byTeacher && (
                <p className={mutedClass}>
                  <span className={strongClass}>Right answer: </span>
                  {right ?? "Not chosen yet"}
                </p>
              )}
              <p className={mutedClass}>
                <span className={strongClass}>Marks: </span>
                {markingRule(q, Number(q.marks) || 0)}
              </p>
              <Textarea
                rows={2}
                value={q.explanation}
                onChange={(e) => onNote(q.id, e.target.value)}
                aria-label={`${byTeacher ? "What a good answer says" : "Why this is right"}, question ${i + 1}`}
                placeholder={
                  byTeacher
                    ? "What must a good answer say? Example: 1 mark for each reason, up to 2."
                    : "Why is this the right answer? (you can leave this empty)"
                }
                className={cn("text-xs", missing && "border-amber-500")}
              />
              {missing && (
                <p className="text-amber-800 dark:text-amber-300">
                  Write this so that students and teachers know how the marks are given.
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** What learners will see after sending, for the two switches in the quiz settings. */
export function quizReleaseText(showMarks: boolean, showGuide: boolean): string {
  const when = showMarks
    ? "right after sending"
    : "when they have no tries left or when the quiz closes";
  if (!showGuide) return `Students see their marks ${when}, but not the right answers.`;
  return showMarks
    ? `Students see their marks and the right answers ${when}, even if they have tries left. To show both only after the last try, switch off "Show marks right after sending".`
    : `Students see their marks and the right answers ${when}.`;
}

export interface GuidePart {
  criterion: string;
  maxMarks: number;
  description?: string;
}

/** A first guide that fits any kind of work. The server uses the same one when staff leave it empty. */
export const STANDARD_GUIDE: GuidePart[] = [
  {
    criterion: "Does the whole task",
    maxMarks: 50,
    description: "Every part of the task is answered or done.",
  },
  {
    criterion: "Correct and clear",
    maxMarks: 30,
    description: "The work is right and easy to understand.",
  },
  {
    criterion: "Own work and examples",
    maxMarks: 20,
    description: "The student uses their own words, ideas or examples.",
  },
];

/** The marking guide of an assignment. The server makes the marks add up when it is saved. */
export function AssignmentGuideEditor({
  parts,
  maxScore,
  onChange,
}: {
  parts: GuidePart[];
  maxScore: number;
  onChange: (parts: GuidePart[]) => void;
}) {
  const total = parts.reduce((sum, p) => sum + (Number(p.maxMarks) || 0), 0);
  const update = (i: number, change: Partial<GuidePart>) =>
    onChange(parts.map((p, at) => (at === i ? { ...p, ...change } : p)));
  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={cn("text-xs", strongClass)}>
          Marking guide ({total} of {countLabel(maxScore, "mark")})
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange([...parts, { criterion: "", maxMarks: Math.max(1, maxScore - total) }])}
          className="h-7 gap-1 text-xs"
        >
          <Plus className="h-3 w-3" />
          Add a part
        </Button>
      </div>
      <p className={cn("text-xs", mutedClass)}>
        {parts.length === 0
          ? "Leave this empty and we make a standard guide when you save."
          : total === maxScore
            ? "Students see this guide with the assignment and again with their marks."
            : `The parts add up to ${total}. When you save, we adjust them to add up to ${maxScore}.`}
      </p>
      {parts.map((part, i) => (
        <div key={i} className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Input
              value={part.criterion}
              maxLength={200}
              onChange={(e) => update(i, { criterion: e.target.value })}
              placeholder="What you look at (example: Clear numbers)"
              aria-label={`Part ${i + 1}: what you look at`}
              className="h-8 min-w-0 flex-1 text-xs"
            />
            <Input
              type="number"
              min={1}
              max={1000}
              value={part.maxMarks}
              onChange={(e) => update(i, { maxMarks: Number(e.target.value) || 0 })}
              aria-label={`Part ${i + 1}: marks`}
              className="h-8 w-20 text-xs"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Remove part ${i + 1}`}
              onClick={() => onChange(parts.filter((_, at) => at !== i))}
              className="h-8 w-8 p-0 text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
          <Input
            value={part.description ?? ""}
            maxLength={500}
            onChange={(e) => update(i, { description: e.target.value })}
            placeholder="What good work looks like (you can leave this empty)"
            aria-label={`Part ${i + 1}: what good work looks like`}
            className="h-8 text-xs"
          />
        </div>
      ))}
    </div>
  );
}

/** The parts as they are saved: without empty ones. */
export function cleanGuide(parts: GuidePart[]): GuidePart[] {
  return parts
    .filter((p) => p.criterion.trim() && Number(p.maxMarks) > 0)
    .map((p) => ({
      criterion: p.criterion.trim(),
      maxMarks: Number(p.maxMarks),
      ...(p.description?.trim() ? { description: p.description.trim() } : {}),
    }));
}

export interface WrittenAnswer {
  id: string;
  prompt: string;
  marks: number;
  explanation?: string;
}

/** The written answers of one quiz, each with its guide and its own marks. Adds up the total. */
export function WrittenAnswersMarker({
  questions,
  answers,
  autoScore,
  onTotal,
}: {
  questions: WrittenAnswer[];
  answers: Record<string, unknown>;
  autoScore: number;
  onTotal: (total: number) => void;
}) {
  const [marks, setMarks] = React.useState<Record<string, string>>({});
  if (questions.length === 0) return null;
  const give = (id: string, value: string) => {
    const next = { ...marks, [id]: value };
    setMarks(next);
    onTotal(
      questions.reduce(
        (sum, q) => sum + Math.min(q.marks, Math.max(0, Number(next[q.id]) || 0)),
        autoScore
      )
    );
  };
  return (
    <div className="space-y-2.5">
      <p className={cn("text-xs", mutedClass)}>
        The other questions are already marked: {countLabel(autoScore, "mark")}. Give marks for the
        written answers and we add up the total.
      </p>
      {questions.map((q) => {
        const answer = answers[q.id];
        return (
          <div key={q.id} className={boxClass}>
            <p className={cn("break-words", strongClass)}>{q.prompt}</p>
            <p className="whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-slate-200">
              {typeof answer === "string" && answer.trim() ? answer : "No answer"}
            </p>
            {q.explanation && (
              <p className={cn("whitespace-pre-line break-words", mutedClass)}>
                <span className={strongClass}>What a good answer says: </span>
                {q.explanation}
              </p>
            )}
            <label className={cn("flex items-center gap-2", mutedClass)}>
              <span>Marks (0 to {q.marks})</span>
              <Input
                type="number"
                min={0}
                max={q.marks}
                step={1}
                value={marks[q.id] ?? ""}
                onChange={(e) => give(q.id, e.target.value)}
                aria-label={`Marks for: ${q.prompt}`}
                className="h-8 w-20 text-xs"
              />
            </label>
          </div>
        );
      })}
    </div>
  );
}
