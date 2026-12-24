"use client";

import * as React from "react";
import { Library, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  GuidanceGate,
  ProgramSelect,
  errorText,
  useGuidanceSetup,
} from "@/features/coordinators/GuidanceShared";
import { QuestionBankPicker } from "@/features/coordinators/QuestionBankPicker";
import { QuizQuestionEditor } from "@/features/coordinators/QuizQuestionEditor";
import {
  makeEmptyQuestion,
  questionProblem,
  toQuestionDraft,
  toSavedQuestion,
  type QuizQuestionDraft,
} from "@/features/coordinators/quiz-questions";
import { guidanceApi, type PlacementTest } from "@/lib/api/guidance-api";

/** The computer grades this test alone, so a short answer needs accepted answers too. */
function testQuestionProblem(q: QuizQuestionDraft): string | null {
  return (
    questionProblem(q) ??
    (q.type === "short_answer" && q.acceptedAnswers.length === 0
      ? "needs at least one accepted answer."
      : null)
  );
}

export function StartingTestView() {
  const { setup, error, reload } = useGuidanceSetup();
  const [chosenProgram, setChosenProgram] = React.useState("");
  const programId = chosenProgram || setup?.programs[0]?.id || "";

  return (
    <GuidanceGate ready={Boolean(setup)} available={setup?.available ?? false} error={error}>
      <ProgramSelect
        programs={setup?.programs ?? []}
        value={programId}
        onChange={setChosenProgram}
      />
      {programId ? (
        <TestEditor
          key={programId}
          programId={programId}
          saved={setup?.tests.find((t) => t.programId === programId) ?? null}
          onSaved={reload}
        />
      ) : (
        <p className="text-sm text-[#64748B]">You are not assigned to a program yet.</p>
      )}
    </GuidanceGate>
  );
}

function TestEditor({
  programId,
  saved,
  onSaved,
}: {
  programId: string;
  saved: PlacementTest | null;
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = React.useState(saved?.title ?? "Find your level");
  const [isActive, setIsActive] = React.useState(saved?.isActive ?? false);
  const [intermediateFrom, setIntermediateFrom] = React.useState(
    String(saved?.intermediateFrom ?? 40)
  );
  const [advancedFrom, setAdvancedFrom] = React.useState(String(saved?.advancedFrom ?? 75));
  const [questions, setQuestions] = React.useState<QuizQuestionDraft[]>(() =>
    (saved?.questions ?? []).map(toQuestionDraft)
  );
  const [bankOpen, setBankOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const save = async () => {
    const mid = Number(intermediateFrom);
    const high = Number(advancedFrom);
    const incomplete = questions.findIndex((q) => testQuestionProblem(q));
    if (title.trim().length < 3) return void toast.error("Give the test a name.");
    if (!(Number.isInteger(mid) && Number.isInteger(high) && mid >= 1 && mid < high && high <= 100)) {
      return void toast.error("The advanced score must be higher than the intermediate score.");
    }
    if (incomplete >= 0) {
      return void toast.error(
        `Question ${incomplete + 1} ${testQuestionProblem(questions[incomplete])}`
      );
    }
    setSaving(true);
    try {
      await guidanceApi.saveTest(programId, {
        title: title.trim(),
        isActive,
        intermediateFrom: mid,
        advancedFrom: high,
        questions: questions.map(toSavedQuestion),
      });
      toast.success(isActive ? "Saved. Students can take this test." : "Saved. The test is off.");
      await onSaved();
    } catch (err) {
      toast.error(errorText(err, "Could not save the test."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {saved && saved.results.taken > 0 && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: "Students tested", value: saved.results.taken },
            { label: "Beginner", value: saved.results.beginner },
            { label: "Intermediate", value: saved.results.intermediate },
            { label: "Advanced", value: saved.results.advanced },
          ].map((s) => (
            <Card key={s.label}>
              <CardContent className="p-4">
                <p className="text-xs font-semibold text-[#64748B]">{s.label}</p>
                <p className="mt-1 font-serif text-2xl font-bold text-[#14265B] dark:text-slate-100">
                  {s.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardContent className="space-y-4 p-5">
          <p className="text-sm text-[#64748B]">
            New students answer these questions and get a suggested level with matching courses. The
            test never stops a student from choosing another course.
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            <FormField id="test-title" label="Test name" required>
              <Input
                id="test-title"
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </FormField>
            <FormField id="test-mid" label="Intermediate from (%)" required>
              <Input
                id="test-mid"
                type="number"
                min={1}
                max={99}
                value={intermediateFrom}
                onChange={(e) => setIntermediateFrom(e.target.value)}
              />
            </FormField>
            <FormField id="test-high" label="Advanced from (%)" required>
              <Input
                id="test-high"
                type="number"
                min={2}
                max={100}
                value={advancedFrom}
                onChange={(e) => setAdvancedFrom(e.target.value)}
              />
            </FormField>
          </div>
          <label
            htmlFor="test-active"
            className="flex items-center gap-3 text-sm font-semibold text-[#14265B] dark:text-slate-100"
          >
            <Switch id="test-active" checked={isActive} onCheckedChange={setIsActive} />
            Students can take this test
          </label>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {questions.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-[#64748B] dark:border-slate-700">
            No questions yet. Add at least 3, from easy to hard.
          </p>
        )}
        {questions.map((q, i) => (
          <QuizQuestionEditor
            key={q.id}
            question={q}
            label={`Q${i + 1}`}
            onChange={(next) =>
              setQuestions((prev) => prev.map((p) => (p.id === next.id ? next : p)))
            }
            actions={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Remove question ${i + 1}`}
                onClick={() => setQuestions((prev) => prev.filter((p) => p.id !== q.id))}
                className="h-7 w-7 p-0 text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            }
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <SecondaryButton
            type="button"
            size="sm"
            disabled={questions.length >= 50}
            onClick={() => setQuestions((prev) => [...prev, makeEmptyQuestion()])}
          >
            <Plus className="h-4 w-4" />
            <span>Add question</span>
          </SecondaryButton>
          <SecondaryButton type="button" size="sm" onClick={() => setBankOpen(true)}>
            <Library className="h-4 w-4" />
            <span>Add from question bank</span>
          </SecondaryButton>
        </div>
        <PrimaryButton type="button" size="sm" loading={saving} onClick={() => void save()}>
          Save test
        </PrimaryButton>
      </div>

      <QuestionBankPicker
        open={bankOpen}
        onOpenChange={setBankOpen}
        programId={programId}
        existing={questions}
        onPick={(picked) => setQuestions((prev) => [...prev, ...picked])}
      />
    </div>
  );
}
