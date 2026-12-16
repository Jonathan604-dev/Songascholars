"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Edit3,
  Plus,
  Save,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { formatDateTime } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";

export type QuizQuestionType =
  | "multiple_choice"
  | "multi_select"
  | "true_false"
  | "short_answer"
  | "fill_blank"
  | "matching";

export interface QuizQuestionDraft {
  id: string;
  type: QuizQuestionType;
  prompt: string;
  options: string[];
  correctIndex: number;
  correctIndices: number[];
  acceptedAnswers: string[];
  matchingPairs: Array<{ left: string; right: string }>;
  marks: number;
  explanation: string;
  imageUrl: string;
  difficulty: "easy" | "medium" | "hard";
}

export interface ManagedQuizRecord {
  id: string;
  cohortId: string;
  chapterId?: string | null;
  lessonId?: string | null;
  title: string;
  description: string;
  instructions: string;
  timeLimitMinutes?: number | null;
  totalMarks: number;
  passingScore: number;
  maxAttempts: number;
  randomizeQuestions: boolean;
  showResultsImmediately: boolean;
  allowAnswerReview: boolean;
  questions: QuizQuestionDraft[];
  questionCount: number;
  attemptCount: number;
  createdAt: string;
}

interface QuizAttemptResult {
  id: string;
  quizId: string;
  quizTitle: string;
  learnerName: string;
  learnerEmail: string;
  attemptNumber: number;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  gradingStatus: string;
  feedback: string;
  submittedAt: string;
}

interface QuizBuilderModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cohort: { id: string; name: string } | null;
  chapters?: Array<{ id: string; title: string }>;
  lessons?: Array<{ id: string; chapterId?: string | null; title: string }>;
  defaultChapterId?: string | null;
  defaultLessonId?: string | null;
  autoOpenCreate?: boolean;
  onChanged?: () => Promise<void>;
}

const QUESTION_TYPE_LABELS: Record<QuizQuestionType, string> = {
  multiple_choice: "Multiple Choice",
  multi_select: "Multiple Select",
  true_false: "True / False",
  short_answer: "Short Answer",
  fill_blank: "Fill in the Blanks",
  matching: "Matching Pairs",
};

function makeEmptyQuestion(type: QuizQuestionType = "multiple_choice"): QuizQuestionDraft {
  const id = `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  if (type === "true_false") {
    return {
      id,
      type,
      prompt: "",
      options: ["True", "False"],
      correctIndex: 0,
      correctIndices: [],
      acceptedAnswers: [],
      matchingPairs: [],
      marks: 1,
      explanation: "",
      imageUrl: "",
      difficulty: "easy",
    };
  }
  if (type === "matching") {
    return {
      id,
      type,
      prompt: "Match each term to its correct definition",
      options: [],
      correctIndex: 0,
      correctIndices: [],
      acceptedAnswers: [],
      matchingPairs: [
        { left: "", right: "" },
        { left: "", right: "" },
      ],
      marks: 2,
      explanation: "",
      imageUrl: "",
      difficulty: "medium",
    };
  }
  if (type === "short_answer" || type === "fill_blank") {
    return {
      id,
      type,
      prompt: "",
      options: [],
      correctIndex: 0,
      correctIndices: [],
      acceptedAnswers: [],
      matchingPairs: [],
      marks: 2,
      explanation: "",
      imageUrl: "",
      difficulty: "medium",
    };
  }
  return {
    id,
    type,
    prompt: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    correctIndices: [0],
    acceptedAnswers: [],
    matchingPairs: [],
    marks: 1,
    explanation: "",
    imageUrl: "",
    difficulty: "medium",
  };
}

export function QuizBuilderModal({
  open,
  onOpenChange,
  cohort,
  chapters = [],
  lessons = [],
  defaultChapterId = null,
  defaultLessonId = null,
  autoOpenCreate = false,
  onChanged,
}: QuizBuilderModalProps) {
  const [view, setView] = React.useState<"list" | "editor" | "results">("list");
  const [loading, setLoading] = React.useState(false);
  const [quizzes, setQuizzes] = React.useState<ManagedQuizRecord[]>([]);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Editor state
  const [editingQuizId, setEditingQuizId] = React.useState<string | null>(null);
  const [editorTab, setEditorTab] = React.useState<"settings" | "questions">("settings");
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [instructions, setInstructions] = React.useState("");
  const [chapterId, setChapterId] = React.useState<string>("none");
  const [lessonId, setLessonId] = React.useState<string>("none");
  const [timeLimitMinutes, setTimeLimitMinutes] = React.useState("");
  const [passingScore, setPassingScore] = React.useState("70");
  const [maxAttempts, setMaxAttempts] = React.useState("3");
  const [randomizeQuestions, setRandomizeQuestions] = React.useState(false);
  const [showResultsImmediately, setShowResultsImmediately] = React.useState(true);
  const [allowAnswerReview, setAllowAnswerReview] = React.useState(true);
  const [questions, setQuestions] = React.useState<QuizQuestionDraft[]>([
    makeEmptyQuestion("multiple_choice"),
  ]);
  const [savingQuiz, setSavingQuiz] = React.useState(false);

  // Results & Manual Grading state
  const [resultsQuiz, setResultsQuiz] = React.useState<ManagedQuizRecord | null>(null);
  const [results, setResults] = React.useState<QuizAttemptResult[]>([]);
  const [loadingResults, setLoadingResults] = React.useState(false);
  const [gradingAttemptId, setGradingAttemptId] = React.useState<string | null>(null);
  const [gradeScore, setGradeScore] = React.useState("");
  const [gradeFeedback, setGradeFeedback] = React.useState("");
  const [savingGrade, setSavingGrade] = React.useState(false);

  const loadQuizzes = React.useCallback(async () => {
    if (!cohort?.id) return;
    setLoading(true);
    try {
      const res = await liveCoordinatorApi.listQuizzes<{ items: ManagedQuizRecord[] }>(
        cohort.id
      );
      setQuizzes(res?.items ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load quizzes.");
    } finally {
      setLoading(false);
    }
  }, [cohort?.id]);

  const openCreateQuiz = React.useCallback(
    (prefillChapter?: string | null, prefillLesson?: string | null) => {
      setEditingQuizId(null);
      setEditorTab("settings");
      setTitle("");
      setDescription("");
      setInstructions("Read each question carefully before submitting.");
      setChapterId(prefillChapter || "none");
      setLessonId(prefillLesson || "none");
      setTimeLimitMinutes("20");
      setPassingScore("70");
      setMaxAttempts("3");
      setRandomizeQuestions(false);
      setShowResultsImmediately(true);
      setAllowAnswerReview(true);
      setQuestions([makeEmptyQuestion("multiple_choice")]);
      setView("editor");
    },
    []
  );

  React.useEffect(() => {
    if (open && cohort?.id) {
      setEditingQuizId(null);
      setResultsQuiz(null);
      void loadQuizzes();
      if (autoOpenCreate) {
        openCreateQuiz(defaultChapterId, defaultLessonId);
      } else {
        setView("list");
      }
    }
  }, [
    open,
    cohort?.id,
    loadQuizzes,
    autoOpenCreate,
    defaultChapterId,
    defaultLessonId,
    openCreateQuiz,
  ]);

  const openEditQuiz = (quiz: ManagedQuizRecord) => {
    setEditingQuizId(quiz.id);
    setEditorTab("settings");
    setTitle(quiz.title);
    setDescription(quiz.description ?? "");
    setInstructions(quiz.instructions ?? "");
    setChapterId(quiz.chapterId ?? "none");
    setLessonId(quiz.lessonId ?? "none");
    setTimeLimitMinutes(quiz.timeLimitMinutes ? String(quiz.timeLimitMinutes) : "");
    setPassingScore(String(quiz.passingScore ?? 70));
    setMaxAttempts(String(quiz.maxAttempts ?? 3));
    setRandomizeQuestions(Boolean(quiz.randomizeQuestions));
    setShowResultsImmediately(Boolean(quiz.showResultsImmediately ?? true));
    setAllowAnswerReview(Boolean(quiz.allowAnswerReview ?? true));
    setQuestions(
      quiz.questions.length > 0
        ? quiz.questions.map((q) => ({
            id: q.id,
            type: q.type ?? "multiple_choice",
            prompt: q.prompt ?? "",
            options: Array.isArray(q.options) ? q.options : [],
            correctIndex: Number(q.correctIndex ?? 0),
            correctIndices: Array.isArray(q.correctIndices) ? q.correctIndices : [],
            acceptedAnswers: Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers : [],
            matchingPairs: Array.isArray(q.matchingPairs) ? q.matchingPairs : [],
            marks: Number(q.marks ?? 1),
            explanation: q.explanation ?? "",
            imageUrl: q.imageUrl ?? "",
            difficulty: q.difficulty ?? "medium",
          }))
        : [makeEmptyQuestion("multiple_choice")]
    );
    setView("editor");
  };

  const openQuizResults = async (quiz: ManagedQuizRecord) => {
    setResultsQuiz(quiz);
    setView("results");
    setGradingAttemptId(null);
    setLoadingResults(true);
    try {
      const res = await liveCoordinatorApi.listQuizResults<{
        items: QuizAttemptResult[];
      }>(quiz.id);
      setResults(res?.items ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load quiz results.");
    } finally {
      setLoadingResults(false);
    }
  };

  const updateQuestion = (index: number, patch: Partial<QuizQuestionDraft>) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, ...patch } : q))
    );
  };

  const changeQuestionType = (index: number, nextType: QuizQuestionType) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== index) return q;
        const fresh = makeEmptyQuestion(nextType);
        return {
          ...fresh,
          id: q.id,
          prompt: q.prompt || fresh.prompt,
          marks: q.marks,
          explanation: q.explanation,
          difficulty: q.difficulty,
        };
      })
    );
  };

  const duplicateQuestion = (index: number) => {
    setQuestions((prev) => {
      const src = prev[index];
      if (!src) return prev;
      const copy: QuizQuestionDraft = {
        ...src,
        id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        options: [...src.options],
        correctIndices: [...src.correctIndices],
        acceptedAnswers: [...src.acceptedAnswers],
        matchingPairs: src.matchingPairs.map((p) => ({ ...p })),
      };
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
  };

  const moveQuestion = (index: number, dir: -1 | 1) => {
    setQuestions((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const removeQuestion = (index: number) => {
    if (questions.length <= 1) {
      toast.error("A quiz must have at least 1 question.");
      return;
    }
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohort?.id) return;
    if (title.trim().length < 3) {
      toast.error("Quiz title must be at least 3 characters.");
      setEditorTab("settings");
      return;
    }

    // Validate questions
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      if (!q.prompt.trim()) {
        toast.error(`Question ${i + 1} needs a question prompt.`);
        setEditorTab("questions");
        return;
      }
      if (q.type === "multiple_choice" || q.type === "multi_select") {
        const cleanOpts = q.options.map((o) => o.trim()).filter(Boolean);
        if (cleanOpts.length < 2) {
          toast.error(`Question ${i + 1} needs at least 2 answer options.`);
          setEditorTab("questions");
          return;
        }
      }
      if (q.type === "matching") {
        const cleanPairs = q.matchingPairs.filter(
          (p) => p.left.trim() && p.right.trim()
        );
        if (cleanPairs.length < 2) {
          toast.error(`Question ${i + 1} needs at least 2 matching pairs.`);
          setEditorTab("questions");
          return;
        }
      }
    }

    const sanitizedQuestions = questions.map((q) => {
      const cleanOpts =
        q.type === "true_false"
          ? ["True", "False"]
          : q.options.map((o) => o.trim()).filter(Boolean);
      return {
        id: q.id,
        type: q.type,
        prompt: q.prompt.trim(),
        options: cleanOpts,
        ...(q.type === "multiple_choice" || q.type === "true_false"
          ? { correctIndex: Math.min(q.correctIndex, Math.max(0, cleanOpts.length - 1)) }
          : {}),
        ...(q.type === "multi_select"
          ? {
              correctIndices: q.correctIndices.filter((idx) => idx < cleanOpts.length),
            }
          : {}),
        ...(q.type === "short_answer" || q.type === "fill_blank"
          ? {
              acceptedAnswers: q.acceptedAnswers.map((a) => a.trim()).filter(Boolean),
            }
          : {}),
        ...(q.type === "matching"
          ? {
              matchingPairs: q.matchingPairs
                .filter((p) => p.left.trim() && p.right.trim())
                .map((p) => ({ left: p.left.trim(), right: p.right.trim() })),
            }
          : {}),
        marks: Math.max(0.5, Number(q.marks) || 1),
        ...(q.explanation.trim() ? { explanation: q.explanation.trim() } : {}),
        ...(q.imageUrl.trim() ? { imageUrl: q.imageUrl.trim() } : {}),
        difficulty: q.difficulty,
      };
    });

    const parsedTime = Number.parseInt(timeLimitMinutes, 10);
    const payload: Record<string, unknown> = {
      title: title.trim(),
      description: description.trim() || undefined,
      instructions: instructions.trim() || undefined,
      chapterId: chapterId === "none" ? (editingQuizId ? null : undefined) : chapterId,
      lessonId: lessonId === "none" ? (editingQuizId ? null : undefined) : lessonId,
      timeLimitMinutes:
        Number.isFinite(parsedTime) && parsedTime > 0
          ? parsedTime
          : editingQuizId
          ? null
          : undefined,
      passingScore: Math.min(100, Math.max(1, Number(passingScore) || 70)),
      maxAttempts: Math.min(50, Math.max(1, Number(maxAttempts) || 3)),
      randomizeQuestions,
      showResultsImmediately,
      allowAnswerReview,
      questions: sanitizedQuestions,
    };

    setSavingQuiz(true);
    try {
      if (editingQuizId) {
        await liveCoordinatorApi.updateQuiz(editingQuizId, payload);
        toast.success(`Quiz "${title.trim()}" updated.`);
      } else {
        await liveCoordinatorApi.createQuiz({
          cohortId: cohort.id,
          ...payload,
        });
        toast.success(`Quiz "${title.trim()}" created.`);
      }
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await loadQuizzes();
      if (onChanged) await onChanged();
      setView("list");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save quiz.");
    } finally {
      setSavingQuiz(false);
    }
  };

  const handleDeleteQuiz = async (quiz: ManagedQuizRecord) => {
    setBusyId(quiz.id);
    try {
      await liveCoordinatorApi.deleteQuiz(quiz.id);
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await loadQuizzes();
      if (onChanged) await onChanged();
      toast.success(`Deleted "${quiz.title}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete quiz.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveManualGrade = async (e: React.FormEvent, attempt: QuizAttemptResult) => {
    e.preventDefault();
    const numericScore = Number(gradeScore);
    if (!Number.isFinite(numericScore) || numericScore < 0) {
      toast.error("Please enter a valid numeric score.");
      return;
    }
    setSavingGrade(true);
    try {
      await liveCoordinatorApi.gradeQuizAttempt(attempt.id, {
        score: numericScore,
        ...(gradeFeedback.trim() ? { feedback: gradeFeedback.trim() } : {}),
      });
      toast.success(`Graded ${attempt.learnerName}'s attempt.`);
      setGradingAttemptId(null);
      if (resultsQuiz) await openQuizResults(resultsQuiz);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save grade.");
    } finally {
      setSavingGrade(false);
    }
  };

  const totalDraftMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 1), 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="flex items-center gap-2 text-[#14265B] dark:text-slate-100">
                <ClipboardCheck className="h-5 w-5 text-[#EF863E]" />
                {view === "list"
                  ? `Quizzes & Examinations — ${cohort?.name ?? "Course"}`
                  : view === "editor"
                  ? editingQuizId
                    ? "Edit Quiz / Examination"
                    : "Create New Quiz / Examination"
                  : `Quiz Results — ${resultsQuiz?.title ?? ""}`}
              </DialogTitle>
              <DialogDescription>
                {view === "list"
                  ? "Build auto-graded and manually graded quizzes across 6 question types and review learner attempts."
                  : view === "editor"
                  ? "Configure quiz rules, time limit, passing score, and add questions with marks and explanations."
                  : "Review learner attempts, pass/fail status, and grade short-answer submissions."}
              </DialogDescription>
            </div>
            {view === "list" ? (
              <PrimaryButton
                type="button"
                size="sm"
                onClick={() => openCreateQuiz(defaultChapterId, defaultLessonId)}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Create Quiz
              </PrimaryButton>
            ) : (
              <SecondaryButton
                type="button"
                size="sm"
                onClick={() => setView("list")}
                className="gap-1.5"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Quizzes
              </SecondaryButton>
            )}
          </div>
        </DialogHeader>

        {/* VIEW 1: QUIZZES LIST */}
        {view === "list" && (
          <div className="space-y-3">
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            ) : quizzes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-3">
                <ClipboardCheck className="mx-auto h-9 w-9 text-slate-400" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                    No quizzes created yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Create chapter quizzes or final examinations with Multiple Choice, Multi-Select, True/False, Short Answer, Fill in the Blanks, and Matching questions.
                  </p>
                </div>
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={() => openCreateQuiz(defaultChapterId, defaultLessonId)}
                  className="gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  Create First Quiz
                </PrimaryButton>
              </div>
            ) : (
              <div className="space-y-3">
                {quizzes.map((quiz) => {
                  const linkedChap = chapters.find((c) => c.id === quiz.chapterId);
                  return (
                    <div
                      key={quiz.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                            {quiz.title}
                          </p>
                          {linkedChap && (
                            <Badge variant="outline" className="text-[11px]">
                              {linkedChap.title}
                            </Badge>
                          )}
                        </div>
                        {quiz.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                            {quiz.description}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{quiz.questionCount} questions</span>
                          <span>{quiz.totalMarks} total marks</span>
                          <span>Pass: {quiz.passingScore}%</span>
                          {quiz.timeLimitMinutes && (
                            <span className="inline-flex items-center gap-0.5">
                              <Clock className="h-3 w-3" />
                              {quiz.timeLimitMinutes} min
                            </span>
                          )}
                          <span className="inline-flex items-center gap-0.5">
                            <Users className="h-3 w-3" />
                            {quiz.attemptCount} attempts
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void openQuizResults(quiz)}
                          className="h-8 text-xs gap-1"
                        >
                          <Award className="h-3.5 w-3.5 text-[#EF863E]" />
                          Results ({quiz.attemptCount})
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEditQuiz(quiz)}
                          className="h-8 text-xs gap-1"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busyId === quiz.id}
                          onClick={() => void handleDeleteQuiz(quiz)}
                          className="h-8 w-8 p-0 text-red-600"
                          title="Delete quiz"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* VIEW 2: CREATE / EDIT QUIZ */}
        {view === "editor" && (
          <form onSubmit={handleSaveQuiz} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditorTab("settings")}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold",
                    editorTab === "settings"
                      ? "bg-[#14265B] text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                  )}
                >
                  1. Quiz Settings
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab("questions")}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold",
                    editorTab === "questions"
                      ? "bg-[#14265B] text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                  )}
                >
                  2. Questions ({questions.length} · {totalDraftMarks} marks)
                </button>
              </div>
            </div>

            {editorTab === "settings" && (
              <div className="space-y-4">
                <FormField id="quiz-title" label="Quiz Title" required>
                  <Input
                    id="quiz-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Chapter 1 Mastery Quiz"
                    required
                  />
                </FormField>

                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="quiz-chapter" label="Related Unit / Chapter (optional)">
                    <Select
                      value={chapterId}
                      onValueChange={(v) => {
                        setChapterId(v);
                        setLessonId("none");
                      }}
                    >
                      <SelectTrigger id="quiz-chapter">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">General Course Quiz</SelectItem>
                        {chapters.map((ch) => (
                          <SelectItem key={ch.id} value={ch.id}>
                            {ch.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>

                  <FormField id="quiz-lesson" label="Related Session (optional)">
                    <Select value={lessonId} onValueChange={setLessonId}>
                      <SelectTrigger id="quiz-lesson">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">All Sessions in Unit</SelectItem>
                        {lessons
                          .filter(
                            (l) => chapterId === "none" || l.chapterId === chapterId
                          )
                          .map((l, idx) => (
                            <SelectItem key={l.id} value={l.id}>
                              Session {idx + 1}: {l.title}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">

                  <FormField id="quiz-time" label="Time Limit (minutes, optional)">
                    <Input
                      id="quiz-time"
                      type="number"
                      min={1}
                      max={360}
                      value={timeLimitMinutes}
                      onChange={(e) => setTimeLimitMinutes(e.target.value)}
                      placeholder="20"
                    />
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="quiz-pass" label="Passing Score (%)" required>
                    <Input
                      id="quiz-pass"
                      type="number"
                      min={1}
                      max={100}
                      value={passingScore}
                      onChange={(e) => setPassingScore(e.target.value)}
                      required
                    />
                  </FormField>

                  <FormField id="quiz-attempts" label="Max Attempts" required>
                    <Input
                      id="quiz-attempts"
                      type="number"
                      min={1}
                      max={50}
                      value={maxAttempts}
                      onChange={(e) => setMaxAttempts(e.target.value)}
                      required
                    />
                  </FormField>
                </div>

                <FormField id="quiz-desc" label="Description">
                  <Textarea
                    id="quiz-desc"
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What topics does this assessment cover?"
                  />
                </FormField>

                <FormField id="quiz-inst" label="Learner Instructions">
                  <Textarea
                    id="quiz-inst"
                    rows={2}
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="Instructions displayed before the learner starts..."
                  />
                </FormField>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Randomize Questions
                    </span>
                    <Switch
                      checked={randomizeQuestions}
                      onCheckedChange={setRandomizeQuestions}
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Show Results Immediately
                    </span>
                    <Switch
                      checked={showResultsImmediately}
                      onCheckedChange={setShowResultsImmediately}
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Allow Answer Review
                    </span>
                    <Switch
                      checked={allowAnswerReview}
                      onCheckedChange={setAllowAnswerReview}
                    />
                  </div>
                </div>
              </div>
            )}

            {editorTab === "questions" && (
              <div className="space-y-4">
                {questions.map((q, qIdx) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge className="bg-[#14265B] text-white">
                          Q{qIdx + 1}
                        </Badge>
                        <Select
                          value={q.type}
                          onValueChange={(v) =>
                            changeQuestionType(qIdx, v as QuizQuestionType)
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
                            updateQuestion(qIdx, {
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
                              updateQuestion(qIdx, {
                                marks: Number(e.target.value) || 1,
                              })
                            }
                            className="h-8 w-16 text-xs bg-white dark:bg-slate-900"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={qIdx === 0}
                          onClick={() => moveQuestion(qIdx, -1)}
                          className="h-7 w-7 p-0"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={qIdx === questions.length - 1}
                          onClick={() => moveQuestion(qIdx, 1)}
                          className="h-7 w-7 p-0"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => duplicateQuestion(qIdx)}
                          className="h-7 w-7 p-0"
                          title="Duplicate question"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removeQuestion(qIdx)}
                          className="h-7 w-7 p-0 text-red-600"
                          title="Delete question"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <Textarea
                      rows={2}
                      value={q.prompt}
                      onChange={(e) =>
                        updateQuestion(qIdx, { prompt: e.target.value })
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
                                updateQuestion(qIdx, { correctIndex: oIdx })
                              }
                              className="h-4 w-4 accent-[#EF863E]"
                            />
                            <Input
                              value={opt}
                              disabled={q.type === "true_false"}
                              onChange={(e) => {
                                const nextOpts = [...q.options];
                                nextOpts[oIdx] = e.target.value;
                                updateQuestion(qIdx, { options: nextOpts });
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
                                  updateQuestion(qIdx, { correctIndices: next });
                                }}
                                className="h-4 w-4 accent-[#EF863E]"
                              />
                              <Input
                                value={opt}
                                onChange={(e) => {
                                  const nextOpts = [...q.options];
                                  nextOpts[oIdx] = e.target.value;
                                  updateQuestion(qIdx, { options: nextOpts });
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
                        <Input
                          value={q.acceptedAnswers.join(", ")}
                          onChange={(e) =>
                            updateQuestion(qIdx, {
                              acceptedAnswers: e.target.value
                                .split(",")
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                          placeholder={
                            q.type === "fill_blank"
                              ? "e.g. HTML, HyperText Markup Language"
                              : "Leave blank to grade manually in Results tab"
                          }
                          className="h-8 text-xs bg-white dark:bg-slate-900"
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
                              updateQuestion(qIdx, {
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
                                updateQuestion(qIdx, { matchingPairs: next });
                              }}
                              placeholder={`Term ${pIdx + 1}`}
                              className="h-8 text-xs bg-white dark:bg-slate-900"
                            />
                            <Input
                              value={pair.right}
                              onChange={(e) => {
                                const next = [...q.matchingPairs];
                                next[pIdx] = { ...pair, right: e.target.value };
                                updateQuestion(qIdx, { matchingPairs: next });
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
                          updateQuestion(qIdx, { explanation: e.target.value })
                        }
                        placeholder="Explanation shown after submission (optional)"
                        className="h-8 text-xs bg-white dark:bg-slate-900"
                      />
                      <Input
                        value={q.imageUrl}
                        onChange={(e) =>
                          updateQuestion(qIdx, { imageUrl: e.target.value })
                        }
                        placeholder="Question image URL (optional)"
                        className="h-8 text-xs bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>
                ))}

                <div className="flex flex-wrap gap-2">
                  <SecondaryButton
                    type="button"
                    size="sm"
                    onClick={() =>
                      setQuestions((prev) => [
                        ...prev,
                        makeEmptyQuestion("multiple_choice"),
                      ])
                    }
                    className="gap-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Question
                  </SecondaryButton>
                </div>
              </div>
            )}

            <DialogFooter className="pt-2">
              <SecondaryButton
                type="button"
                onClick={() => setView("list")}
                disabled={savingQuiz}
              >
                Cancel
              </SecondaryButton>
              <PrimaryButton
                type="submit"
                disabled={savingQuiz}
                className="gap-1.5"
              >
                <Save className="h-4 w-4" />
                {savingQuiz
                  ? "Saving..."
                  : editingQuizId
                  ? "Save Quiz Changes"
                  : "Publish Quiz"}
              </PrimaryButton>
            </DialogFooter>
          </form>
        )}

        {/* VIEW 3: QUIZ RESULTS & MANUAL GRADING */}
        {view === "results" && (
          <div className="space-y-3">
            {loadingResults ? (
              <div className="space-y-2">
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </div>
            ) : results.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                No learners have attempted this quiz yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {results.map((att) => (
                  <div
                    key={att.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#14265B] dark:text-slate-100">
                          {att.learnerName}{" "}
                          <span className="font-normal text-slate-500">
                            ({att.learnerEmail})
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Attempt #{att.attemptNumber} · Submitted{" "}
                          {formatDateTime(att.submittedAt)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#14265B] dark:text-slate-100">
                          {att.score} / {att.maxScore} ({att.percentage}%)
                        </span>
                        {att.gradingStatus === "pending_manual" ? (
                          <Badge className="bg-amber-600 text-white">
                            Needs Manual Grading
                          </Badge>
                        ) : att.passed ? (
                          <Badge className="bg-emerald-700 text-white gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            Passed
                          </Badge>
                        ) : (
                          <Badge className="bg-red-700 text-white gap-1">
                            <XCircle className="h-3 w-3" />
                            Failed
                          </Badge>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setGradingAttemptId(
                              gradingAttemptId === att.id ? null : att.id
                            );
                            setGradeScore(String(att.score));
                            setGradeFeedback(att.feedback ?? "");
                          }}
                          className="h-7 text-xs"
                        >
                          Grade / Feedback
                        </Button>
                      </div>
                    </div>

                    {att.feedback && gradingAttemptId !== att.id && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-md px-2.5 py-1.5">
                        Feedback: {att.feedback}
                      </p>
                    )}

                    {gradingAttemptId === att.id && (
                      <form
                        onSubmit={(e) => handleSaveManualGrade(e, att)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 space-y-2.5"
                      >
                        <div className="grid gap-2 sm:grid-cols-3">
                          <Input
                            type="number"
                            min={0}
                            max={att.maxScore}
                            value={gradeScore}
                            onChange={(e) => setGradeScore(e.target.value)}
                            placeholder={`Score (0 - ${att.maxScore})`}
                            required
                          />
                          <Input
                            value={gradeFeedback}
                            onChange={(e) => setGradeFeedback(e.target.value)}
                            placeholder="Assessor feedback for learner..."
                            className="sm:col-span-2"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <SecondaryButton
                            type="button"
                            size="sm"
                            onClick={() => setGradingAttemptId(null)}
                          >
                            Cancel
                          </SecondaryButton>
                          <PrimaryButton
                            type="submit"
                            size="sm"
                            disabled={savingGrade}
                          >
                            {savingGrade ? "Saving..." : "Save Grade"}
                          </PrimaryButton>
                        </div>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {view === "list" && (
          <DialogFooter>
            <SecondaryButton type="button" onClick={() => onOpenChange(false)}>
              Done
            </SecondaryButton>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
