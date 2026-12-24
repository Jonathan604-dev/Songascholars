"use client";

import * as React from "react";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { errorText } from "@/features/coordinators/GuidanceShared";
import {
  QUESTION_TYPE_LABELS,
  newQuestionId,
  toQuestionDraft,
  type QuizQuestionDraft,
} from "@/features/coordinators/quiz-questions";
import { guidanceApi, type BankQuestion } from "@/lib/api/guidance-api";

const same = (a: { type: string; prompt: string }, b: { type: string; prompt: string }) =>
  a.type === b.type && a.prompt.trim().toLowerCase() === b.prompt.trim().toLowerCase();

/** Copies questions out of the bank, for a course classroom or for a whole program. */
export function QuestionBankPicker({
  open,
  onOpenChange,
  cohortId,
  programId,
  existing,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cohortId?: string;
  programId?: string;
  existing: QuizQuestionDraft[];
  onPick: (questions: QuizQuestionDraft[]) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add from question bank</DialogTitle>
          <DialogDescription>
            Questions are copied. Changing one here later does not change the question bank.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <PickerBody
            cohortId={cohortId}
            programId={programId}
            existing={existing}
            onCancel={() => onOpenChange(false)}
            onPick={(picked) => {
              onPick(picked);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PickerBody({
  cohortId,
  programId,
  existing,
  onCancel,
  onPick,
}: {
  cohortId?: string;
  programId?: string;
  existing: QuizQuestionDraft[];
  onCancel: () => void;
  onPick: (questions: QuizQuestionDraft[]) => void;
}) {
  const [items, setItems] = React.useState<BankQuestion[] | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");
  const [selected, setSelected] = React.useState<Set<string>>(new Set());

  React.useEffect(() => {
    let active = true;
    guidanceApi
      .listQuestions(cohortId)
      .then((res) => {
        if (!active) return;
        setItems(res.items.filter((i) => !programId || i.programId === programId));
        if (!res.available) setMessage("The question bank is not switched on yet.");
      })
      .catch((err) => {
        if (active) setMessage(errorText(err, "Could not load the question bank."));
      });
    return () => {
      active = false;
    };
  }, [cohortId, programId]);

  if (message) return <p className="py-8 text-center text-sm text-[#64748B]">{message}</p>;
  if (!items) {
    return (
      <div className="space-y-2" aria-busy="true">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-[#64748B]">
        The question bank is empty. Save questions from a quiz, or add them on the Question Bank page.
      </p>
    );
  }

  const q = search.trim().toLowerCase();
  const shown = items.filter(
    (i) => !q || i.topic.toLowerCase().includes(q) || i.question.prompt.toLowerCase().includes(q)
  );
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <div className="space-y-4">
      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by topic or question"
        aria-label="Search by topic or question"
      />
      <ul className="space-y-2">
        {shown.map((item) => {
          const used = existing.some((e) => same(e, item.question));
          return (
            <li key={item.id}>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 text-sm has-[:disabled]:cursor-default has-[:disabled]:opacity-60 dark:border-slate-700">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-[#EF863E]"
                  disabled={used}
                  checked={selected.has(item.id)}
                  onChange={() => toggle(item.id)}
                />
                <span className="min-w-0">
                  <span className="block break-words font-semibold text-[#14265B] dark:text-slate-100">
                    {item.question.prompt}
                  </span>
                  <span className="text-xs text-[#64748B]">
                    {item.topic}, {QUESTION_TYPE_LABELS[item.question.type]}
                    {used ? ", already added" : ""}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && (
        <p className="text-sm text-[#64748B]">No question matches your search.</p>
      )}
      <DialogFooter>
        <SecondaryButton type="button" onClick={onCancel}>
          Cancel
        </SecondaryButton>
        <PrimaryButton
          type="button"
          disabled={selected.size === 0}
          onClick={() =>
            onPick(
              items
                .filter((i) => selected.has(i.id))
                .map((i) => toQuestionDraft({ ...i.question, id: newQuestionId() }))
            )
          }
        >
          {selected.size > 0 ? `Add ${selected.size}` : "Add"}
        </PrimaryButton>
      </DialogFooter>
    </div>
  );
}
