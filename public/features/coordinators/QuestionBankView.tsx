"use client";

import * as React from "react";
import { Edit3, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  GuidanceGate,
  ProgramSelect,
  errorText,
  useGuidanceSetup,
} from "@/features/coordinators/GuidanceShared";
import { QuizQuestionEditor } from "@/features/coordinators/QuizQuestionEditor";
import {
  QUESTION_TYPE_LABELS,
  makeEmptyQuestion,
  questionProblem,
  toQuestionDraft,
  toSavedQuestion,
  type QuizQuestionDraft,
} from "@/features/coordinators/quiz-questions";
import { guidanceApi, type BankQuestion } from "@/lib/api/guidance-api";
import { runSoon } from "@/lib/utils/run-soon";

interface Editing {
  id: string | null;
  topic: string;
  question: QuizQuestionDraft;
}

export function QuestionBankView() {
  const { setup, error } = useGuidanceSetup();
  const [items, setItems] = React.useState<BankQuestion[] | null>(null);
  const [listError, setListError] = React.useState<string | null>(null);
  const [chosenProgram, setChosenProgram] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [editing, setEditing] = React.useState<Editing | null>(null);
  const [deleting, setDeleting] = React.useState<BankQuestion | null>(null);
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      setItems((await guidanceApi.listQuestions()).items);
      setListError(null);
    } catch (err) {
      setListError(errorText(err, "Could not load the question bank."));
    }
  }, []);
  React.useEffect(() => runSoon(() => {
    void load();
  }), [load]);

  const programId = chosenProgram || setup?.programs[0]?.id || "";
  const mine = (items ?? []).filter((i) => i.programId === programId);
  const q = search.trim().toLowerCase();
  const shown = mine.filter(
    (i) => !q || i.topic.toLowerCase().includes(q) || i.question.prompt.toLowerCase().includes(q)
  );
  const topics = Array.from(new Set(shown.map((i) => i.topic)));
  const allTopics = Array.from(new Set(mine.map((i) => i.topic)));

  const save = async () => {
    if (!editing) return;
    const topic = editing.topic.trim();
    const problem = questionProblem(editing.question);
    if (topic.length < 2 || problem) {
      toast.error(problem ? `This question ${problem}` : "Give the question a topic.");
      return;
    }
    setSaving(true);
    try {
      const question = toSavedQuestion(editing.question);
      if (editing.id) {
        await guidanceApi.updateQuestion(editing.id, topic, question);
        toast.success("Question updated.");
      } else {
        const res = await guidanceApi.addQuestions({ programId, topic, questions: [question] });
        if (res.added === 0) {
          toast.error("This question is already in the question bank.");
          return;
        }
        toast.success("Question added.");
      }
      setEditing(null);
      await load();
    } catch (err) {
      toast.error(errorText(err, "Could not save the question."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GuidanceGate
      ready={Boolean(setup && items)}
      available={setup?.available ?? false}
      error={error ?? listError}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by topic or question"
            aria-label="Search by topic or question"
            className="max-w-xs"
          />
          <ProgramSelect
            programs={setup?.programs ?? []}
            value={programId}
            onChange={setChosenProgram}
          />
        </div>
        <PrimaryButton
          type="button"
          size="sm"
          disabled={!programId}
          onClick={() => setEditing({ id: null, topic: "", question: makeEmptyQuestion() })}
        >
          <Plus className="h-4 w-4" />
          <span>Add question</span>
        </PrimaryButton>
      </div>

      {mine.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-[#64748B]">
            No questions yet. Add one here, or save questions from any quiz, then use them again in
            other courses and in the starting test.
          </CardContent>
        </Card>
      ) : shown.length === 0 ? (
        <p className="text-sm text-[#64748B]">No question matches your search.</p>
      ) : (
        topics.map((topic) => (
          <section key={topic} className="space-y-2">
            <h2 className="font-serif text-base font-bold text-[#14265B] dark:text-slate-100">
              {topic}
            </h2>
            <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-900">
              {shown
                .filter((i) => i.topic === topic)
                .map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold text-[#1E293B] dark:text-slate-100">
                        {item.question.prompt}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {QUESTION_TYPE_LABELS[item.question.type]}, {item.question.difficulty}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <SecondaryButton
                        type="button"
                        size="sm"
                        onClick={() =>
                          setEditing({
                            id: item.id,
                            topic: item.topic,
                            question: toQuestionDraft(item.question),
                          })
                        }
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Change</span>
                      </SecondaryButton>
                      <SecondaryButton type="button" size="sm" onClick={() => setDeleting(item)}>
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </SecondaryButton>
                    </div>
                  </li>
                ))}
            </ul>
          </section>
        ))
      )}

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit question" : "Add question"}</DialogTitle>
            <DialogDescription>
              Quizzes that already use this question keep their own copy.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <FormField id="bank-topic" label="Topic" required>
                <Input
                  id="bank-topic"
                  list="bank-topics"
                  maxLength={120}
                  value={editing.topic}
                  onChange={(e) => setEditing({ ...editing, topic: e.target.value })}
                  placeholder="For example: Budgeting"
                />
              </FormField>
              <datalist id="bank-topics">
                {allTopics.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
              <QuizQuestionEditor
                question={editing.question}
                label="Question"
                onChange={(question) => setEditing({ ...editing, question })}
              />
            </div>
          )}
          <DialogFooter>
            <SecondaryButton type="button" onClick={() => setEditing(null)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="button" loading={saving} onClick={() => void save()}>
              Save question
            </PrimaryButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this question?"
        description={`"${deleting?.question.prompt ?? ""}" will leave the question bank. Quizzes that already use it keep their copy.`}
        confirmLabel="Delete question"
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await guidanceApi.deleteQuestion(deleting.id);
            toast.success("Question deleted.");
            setDeleting(null);
            await load();
          } catch (err) {
            toast.error(errorText(err, "Could not delete the question."));
          }
        }}
      />
    </GuidanceGate>
  );
}
