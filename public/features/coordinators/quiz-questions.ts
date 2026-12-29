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

export function newQuestionId(): string {
  return `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const QUESTION_TYPE_LABELS: Record<QuizQuestionType, string> = {
  multiple_choice: "One right answer",
  multi_select: "Several right answers",
  true_false: "True / False",
  short_answer: "Short answer",
  fill_blank: "Missing word",
  matching: "Pairs that go together",
};

export function makeEmptyQuestion(type: QuizQuestionType = "multiple_choice"): QuizQuestionDraft {
  const id = newQuestionId();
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

/** Fills in the fields the editor needs from a saved question. */
export function toQuestionDraft(q: Partial<QuizQuestionDraft> & { id: string }): QuizQuestionDraft {
  return {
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
  };
}

export function changeQuestionType(
  q: QuizQuestionDraft,
  type: QuizQuestionType
): QuizQuestionDraft {
  const fresh = makeEmptyQuestion(type);
  return {
    ...fresh,
    id: q.id,
    prompt: q.prompt || fresh.prompt,
    marks: q.marks,
    explanation: q.explanation,
    difficulty: q.difficulty,
  };
}

/** What is still missing, worded to follow "Question 3", or null when the question is complete. */
export function questionProblem(q: QuizQuestionDraft): string | null {
  if (q.prompt.trim().length < 2) return "needs a question.";
  const filled = (i: number) => Boolean(q.options[i]?.trim());
  if (q.type === "multiple_choice" || q.type === "multi_select") {
    if (q.options.filter((o) => o.trim()).length < 2) return "needs at least 2 answer options.";
  }
  if (q.type === "multiple_choice" && !filled(q.correctIndex)) {
    return "needs a correct answer that is not blank.";
  }
  if (q.type === "multi_select" && !q.correctIndices.some(filled)) {
    return "needs at least one correct answer.";
  }
  if (q.type === "fill_blank" && q.acceptedAnswers.length === 0) {
    return "needs at least one accepted answer.";
  }
  if (
    q.type === "matching" &&
    q.matchingPairs.filter((p) => p.left.trim() && p.right.trim()).length < 2
  ) {
    return "needs at least 2 matching pairs.";
  }
  return null;
}

/** The question as it is saved. Blank options are dropped and the correct answers move with them. */
export function toSavedQuestion(q: QuizQuestionDraft): Record<string, unknown> {
  const kept =
    q.type === "true_false"
      ? [0, 1]
      : q.options.map((_, i) => i).filter((i) => Boolean(q.options[i].trim()));
  const options =
    q.type === "true_false" ? ["True", "False"] : kept.map((i) => q.options[i].trim());
  return {
    id: q.id,
    type: q.type,
    prompt: q.prompt.trim(),
    options,
    ...(q.type === "multiple_choice" || q.type === "true_false"
      ? { correctIndex: Math.max(0, kept.indexOf(q.correctIndex)) }
      : {}),
    ...(q.type === "multi_select"
      ? { correctIndices: q.correctIndices.map((i) => kept.indexOf(i)).filter((i) => i >= 0) }
      : {}),
    ...(q.type === "short_answer" || q.type === "fill_blank"
      ? { acceptedAnswers: q.acceptedAnswers.map((a) => a.trim()).filter(Boolean) }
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
}
